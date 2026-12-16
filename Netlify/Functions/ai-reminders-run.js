// Sends due shopping-reminder emails. Runs once a day from Vercel Cron (see vercel.json) and needs the CRON_SECRET setting.
// Only customers who switched on shopping memory AND reminders (marketing consent) are emailed. Each email says how to stop.
const { json, sb, enc } = require("./_lib");
const S = require("./_shop");
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

exports.handler = async (event) => {
  const secret = String(process.env.CRON_SECRET || "");
  const auth = String((event.headers || {}).authorization || (event.headers || {}).Authorization || "");
  if (!secret || auth !== "Bearer " + secret) return json(401, { error: "Not allowed." });
  const today = new Date().toISOString().slice(0, 10);
  const due = S.rows(await sb("/rest/v1/shopping_reminders?select=id,customer_id,product_id&active=eq.true&sent_at=is.null&remind_on=lte." + today + "&limit=40"));
  const cat = (await S.loadCatalogue()) || [], site = String(process.env.SITE_URL || "https://psori-cure-store.vercel.app").replace(/\/+$/, "");
  let sent = 0, skipped = 0;
  for (const r of due) {
    const m = S.rows(await sb("/rest/v1/shopping_memory?select=enabled,reminder_optin&customer_id=eq." + enc(r.customer_id)))[0];
    const c = S.rows(await sb("/rest/v1/customers?select=email,full_name&id=eq." + enc(r.customer_id)))[0], p = cat.find((x) => x.id === r.product_id);
    if (!m || !m.enabled || !m.reminder_optin || !c || !c.email || !p || p.inStock === false) { await sb("/rest/v1/shopping_reminders?id=eq." + enc(r.id), { method: "PATCH", body: { active: false } }); skipped++; continue; }
    const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto"><h2 style="font-family:Georgia,serif">A reminder from PSORI CURE</h2><p>Hello ${esc((c.full_name || "").split(" ")[0] || "there")}, you asked us to remind you about <strong>${esc(p.name)}</strong> (${esc(p.currency)} ${p.price}).</p><p><a href="${site}/product.html?id=${encodeURIComponent(p.id)}">View the product</a></p><p style="font-size:12px;color:#777">You get this because you turned on shopping reminders. To stop, open your account, then Shopping memory, and switch reminders off. PSORI CURE products are skincare, not a medical treatment.</p></div>`;
    const out = await S.sendMail(c.email, c.full_name, "Your reminder: " + p.name + " | PSORI CURE", html);
    if (out.ok) { await sb("/rest/v1/shopping_reminders?id=eq." + enc(r.id), { method: "PATCH", body: { sent_at: new Date().toISOString(), active: false } }); sent++; } else skipped++;
  }
  return json(200, { due: due.length, sent, skipped });
};
