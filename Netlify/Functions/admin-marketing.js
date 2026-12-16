// Owners and managers only. Marketing tools. GET ?view=overview | audience&audience=all|repeat|inactive
// POST { action }: campaign.save | campaign.submit | campaign.approve | campaign.test | campaign.send | campaign.cancel
//                  config.save (owner: switch abandoned-cart / repeat-purchase reminders on or off)   loyalty.save (owner)   loyalty.adjust
// Rules: nothing is sent until a person approves it. Email goes only to customers who agreed to marketing and email, and every email has an unsubscribe link.
const { json, sb, enc, str, UUID, readBody, getStaff, allowed, tooMany, log, dbError } = require("./_lib");
const S = require("./_shop");
const B = require("./_biz");
const wa = require("./_whatsapp");
const num = (v, a, b) => { const n = Number(v); return Number.isFinite(n) && n >= a && n <= b ? Math.round(n) : null; };

async function audience(kind) {
  const list = await B.consentedCustomers();
  if (kind === "all") return list;
  const orders = (await B.fetchOrders(null)) || [], per = {}, last = {};
  for (const o of orders) if (o.customer_id && !B.LOST.includes(o.status)) { per[o.customer_id] = (per[o.customer_id] || 0) + 1; if (!last[o.customer_id] || o.created_at > last[o.customer_id]) last[o.customer_id] = o.created_at; }
  if (kind === "repeat") return list.filter((c) => (per[c.id] || 0) >= 2);
  return list.filter((c) => per[c.id] && Date.now() - Date.parse(last[c.id]) > 60 * 86400000); // inactive: has bought, but not in 60 days
}

exports.handler = async (event) => {
  const st = await getStaff(event); if (st.error) return st.error;
  if (!["owner", "manager"].includes(st.role)) return json(403, { error: "Only owners and managers can use marketing tools." });
  const who = st.user.email || st.user.id;

  if (event.httpMethod === "GET") {
    const q = event.queryStringParameters || {}, view = str(q.view, 20) || "overview";
    if (view === "audience") { const a = await audience(["all", "repeat", "inactive"].includes(q.audience) ? q.audience : "all"); return json(200, { count: a.length }); }
    const [mc, lc, camps, led, refs, cons, wcfg] = await Promise.all([B.getCfg("marketing_config"), B.getCfg("loyalty_config"), sb("/rest/v1/marketing_campaigns?select=*&order=created_at.desc&limit=40"),
      sb("/rest/v1/loyalty_ledger?select=points&limit=5000"), sb("/rest/v1/referrals?select=status&limit=2000"), B.consentedCustomers(), wa.getConfig()]);
    const pts = S.rows(led), waState = wa.apiState(wcfg);
    return json(200, { tables_ready: camps.ok, marketing_config: mc, loyalty_config: lc, campaigns: S.rows(camps), consented_customers: cons.length,
      loyalty: { points_issued: B.sum(pts.filter((x) => x.points > 0), (x) => x.points), points_redeemed: -B.sum(pts.filter((x) => x.points < 0), (x) => x.points), referrals: S.rows(refs).length, referrals_rewarded: S.rows(refs).filter((x) => x.status === "rewarded").length },
      channels: { email: { ready: !!(process.env.BREVO_API_KEY && process.env.MAIL_FROM), note: "Brevo free plan: about 300 emails a day." }, whatsapp: { ready: waState === "working", note: waState === "working" ? "Needs an approved marketing template (not built yet)." : "Needs the Meta WhatsApp API and approved templates." }, sms: { ready: false, note: "Not connected. Needs an SMS provider." } } });
  }
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  const b = readBody(event); if (!b) return json(400, { error: "Invalid request." });
  const action = str(b.action, 24), bad = (m) => json(400, { error: m });
  if (!(await allowed(event, "adminmkt", 60, 3600))) return tooMany();
  const camp = async () => UUID.test(String(b.id || "")) ? S.rows(await sb("/rest/v1/marketing_campaigns?select=*&id=eq." + enc(b.id)))[0] : null;

  if (action === "campaign.save") {
    const row = { name: str(b.name, 100), channel: ["email", "whatsapp", "sms"].includes(b.channel) ? b.channel : "email", subject: str(b.subject, 150), body: str(b.body, 4000), audience: ["all", "repeat", "inactive"].includes(b.audience) ? b.audience : "all", status: "draft" };
    if (row.name.length < 2 || row.body.length < 10) return bad("Please enter a campaign name and a message of at least 10 characters.");
    if (row.channel === "email" && row.subject.length < 3) return bad("Please enter an email subject.");
    if (B.claim(row.subject + " " + row.body)) return bad("The message contains a medical or guarantee-style claim (for example cure, heal or guaranteed). Please reword it. Our products are skincare, not medicine.");
    let r;
    if (b.id) { const c = await camp(); if (!c) return json(404, { error: "Campaign not found." }); if (c.status === "sent") return bad("A sent campaign cannot be edited. Duplicate it instead."); r = await sb("/rest/v1/marketing_campaigns?id=eq." + enc(c.id), { method: "PATCH", prefer: "return=representation", body: { ...row, approved_by: null, approved_at: null } }); }
    else r = await sb("/rest/v1/marketing_campaigns", { method: "POST", prefer: "return=representation", body: { ...row, created_by: who } });
    if (!r.ok) return dbError(r); await log(st.user.id, st.role, "campaign.save", "campaign", r.data[0].id, {}); return json(200, r.data[0]);
  }
  if (["campaign.submit", "campaign.approve", "campaign.cancel", "campaign.test", "campaign.send"].includes(action)) {
    const c = await camp(); if (!c) return json(404, { error: "Campaign not found." });
    const set = async (body) => { const r = await sb("/rest/v1/marketing_campaigns?id=eq." + enc(c.id), { method: "PATCH", prefer: "return=representation", body }); return r.ok ? json(200, r.data[0]) : dbError(r); };
    if (action === "campaign.submit") { if (c.status !== "draft") return bad("Only a draft can be submitted."); await log(st.user.id, st.role, action, "campaign", c.id, {}); return set({ status: "pending" }); }
    if (action === "campaign.approve") { if (c.status !== "pending") return bad("Submit the campaign for approval first."); await log(st.user.id, st.role, action, "campaign", c.id, {}); return set({ status: "approved", approved_by: who, approved_at: new Date().toISOString() }); }
    if (action === "campaign.cancel") { if (c.status === "sent") return bad("This campaign was already sent."); await log(st.user.id, st.role, action, "campaign", c.id, {}); return set({ status: "cancelled" }); }
    if (c.channel !== "email") return bad(c.channel === "whatsapp" ? "WhatsApp campaigns need the Meta WhatsApp API and an approved marketing template. They are not switched on yet." : "SMS campaigns are not connected yet (an SMS provider is needed).");
    if (!(process.env.BREVO_API_KEY && process.env.MAIL_FROM)) return bad("Email is not set up (BREVO_API_KEY and MAIL_FROM in Vercel).");
    const mail = (cid, name, email) => S.sendMail(email, name, c.subject, B.marketingHtml(c.subject, c.body, cid, { label: "Visit PSORI CURE", url: B.site() }), { "List-Unsubscribe": "<" + B.site() + "/api/unsubscribe?c=" + cid + "&t=" + B.unsubToken(cid) + ">", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
    if (action === "campaign.test") { if (!st.user.email) return bad("Your login has no email address."); const r = await mail("00000000-0000-4000-8000-000000000000", "Test", st.user.email); return r.ok ? json(200, { sent: 1, message: "A test email was sent to " + st.user.email + "." }) : json(502, { error: "The test email could not be sent (" + r.detail + ")." }); }
    // send
    if (c.status !== "approved") return bad("A campaign can only be sent after it is approved.");
    const list = (await audience(c.audience)).slice(0, 250); let sent = 0, skipped = 0;
    await sb("/rest/v1/marketing_campaigns?id=eq." + enc(c.id), { method: "PATCH", body: { status: "sent", sent_at: new Date().toISOString() } }); // mark first so a double click cannot send twice
    for (const x of list) {
      const done = S.rows(await sb("/rest/v1/marketing_log?select=id&kind=eq.campaign&ref=eq." + enc(c.id) + "&customer_id=eq." + enc(x.id) + "&limit=1")); if (done.length) { skipped++; continue; }
      const r = await mail(x.id, x.full_name, x.email); await B.logSend(x.id, "campaign", c.id, r.ok ? "sent" : "failed"); r.ok ? sent++ : skipped++;
    }
    await log(st.user.id, st.role, action, "campaign", c.id, { sent, skipped }); return set({ sent_count: sent, skipped_count: skipped });
  }
  if (action === "config.save" || action === "loyalty.save") {
    if (st.role !== "owner") return json(403, { error: "Only the owner can switch automatic marketing or the rewards program on or off." });
    if (action === "config.save") {
      const mc = await B.getCfg("marketing_config"), ac = b.abandoned_cart || {}, rp = b.repeat_purchase || {};
      const next = { ...mc, abandoned_cart: { enabled: ac.enabled === true, after_hours: num(ac.after_hours, 2, 168) || mc.abandoned_cart.after_hours }, repeat_purchase: { enabled: rp.enabled === true, after_days: num(rp.after_days, 14, 365) || mc.repeat_purchase.after_days } };
      if (!(await B.saveCfg("marketing_config", next))) return json(500, { error: "Could not save." }); await log(st.user.id, st.role, action, "settings", "marketing_config", next); return json(200, next);
    }
    const lc = await B.getCfg("loyalty_config"), c = b.config || {}, next = { ...lc, enabled: c.enabled === true, earn_per_100: num(c.earn_per_100, 0, 100) ?? lc.earn_per_100, redeem_points: num(c.redeem_points, 10, 100000) ?? lc.redeem_points, redeem_value: num(c.redeem_value, 10, 100000) ?? lc.redeem_value, referral_points: num(c.referral_points, 0, 100000) ?? lc.referral_points };
    if (!(await B.saveCfg("loyalty_config", next))) return json(500, { error: "Could not save." }); await log(st.user.id, st.role, action, "settings", "loyalty_config", next); return json(200, next);
  }
  if (action === "loyalty.adjust") {
    if (!UUID.test(String(b.customer_id || ""))) return bad("Customer not found."); const pts = num(b.points, -100000, 100000); if (!pts) return bad("Enter a number of points (use a minus sign to remove points).");
    if (pts < 0 && (await B.balance(b.customer_id)) + pts < 0) return bad("That would make the balance negative.");
    const ok = await B.award(b.customer_id, pts, "manual", "m" + Date.now()); if (!ok) return json(500, { error: "Could not save." });
    await log(st.user.id, st.role, action, "customer", b.customer_id, { points: pts, note: str(b.note, 200) }); return json(200, { balance: await B.balance(b.customer_id) });
  }
  return bad("Unknown action.");
};
