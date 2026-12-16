// Daily job (Vercel Cron, needs CRON_SECRET). 1) shopping reminders (Phase 10)  2) abandoned-cart emails  3) repeat-purchase emails.
// Automations run only if the owner switched them on in the admin Marketing tab. Only customers with marketing consent AND email on are emailed.
const { json, sb, enc } = require("./_lib");
const S = require("./_shop");
const B = require("./_biz");
const reminders = require("./ai-reminders-run");

exports.handler = async (event) => {
  const secret = String(process.env.CRON_SECRET || ""), h = event.headers || {};
  if (!secret || String(h.authorization || h.Authorization || "") !== "Bearer " + secret) return json(401, { error: "Not allowed." });
  const out = { reminders: null, abandoned_cart: { sent: 0, skipped: 0 }, repeat_purchase: { sent: 0, skipped: 0 } };
  try { const r = await reminders.handler(event); out.reminders = JSON.parse(r.body); } catch (e) { out.reminders = { error: "failed" }; }
  const cfg = await B.getCfg("marketing_config");
  if (!(process.env.BREVO_API_KEY && process.env.MAIL_FROM) || (!cfg.abandoned_cart.enabled && !cfg.repeat_purchase.enabled)) return json(200, out);
  const list = await B.consentedCustomers(), byId = new Map(list.map((c) => [c.id, c]));
  const send = (c, subject, title, text, url, label) => S.sendMail(c.email, c.full_name, subject, B.marketingHtml(title, text, c.id, { label, url }), { "List-Unsubscribe": "<" + B.site() + "/api/unsubscribe?c=" + c.id + "&t=" + B.unsubToken(c.id) + ">", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
  const first = (c) => String(c.full_name || "").split(" ")[0] || "there";

  if (cfg.abandoned_cart.enabled) {
    const before = new Date(Date.now() - cfg.abandoned_cart.after_hours * 3600000).toISOString(), after = new Date(Date.now() - 7 * 86400000).toISOString();
    for (const cart of S.rows(await sb("/rest/v1/carts?select=id,customer_id,updated_at&status=eq.active&updated_at=lte." + enc(before) + "&updated_at=gte." + enc(after) + "&limit=40"))) {
      const c = byId.get(cart.customer_id); if (!c) { out.abandoned_cart.skipped++; continue; }
      const items = S.rows(await sb("/rest/v1/cart_items?select=quantity&cart_id=eq." + enc(cart.id) + "&limit=1"));
      if (!items.length || S.rows(await sb("/rest/v1/marketing_log?select=id&kind=eq.abandoned_cart&ref=eq." + enc(cart.id) + "&limit=1")).length || (await B.sentRecently(c.id, "abandoned_cart", 3))) { out.abandoned_cart.skipped++; continue; }
      const r = await send(c, "You left something in your cart | PSORI CURE", "Your cart is waiting", `Hello ${first(c)},\n\nYou left some items in your cart. They are saved for you, so you can finish your order whenever you are ready.`, B.site() + "/", "Go to my cart");
      await B.logSend(c.id, "abandoned_cart", cart.id, r.ok ? "sent" : "failed"); r.ok ? out.abandoned_cart.sent++ : out.abandoned_cart.skipped++;
    }
  }
  if (cfg.repeat_purchase.enabled) {
    const days = cfg.repeat_purchase.after_days, cutoff = new Date(Date.now() - days * 86400000).toISOString(), last = {};
    for (const o of S.rows(await sb("/rest/v1/orders?select=customer_id,created_at&status=eq.delivered&customer_id=not.is.null&order=created_at.desc&limit=1000"))) if (!last[o.customer_id]) last[o.customer_id] = o.created_at;
    const recent = new Set(S.rows(await sb("/rest/v1/orders?select=customer_id&created_at=gte." + enc(cutoff) + "&limit=1000")).map((o) => o.customer_id));
    let n = 0;
    for (const [cid, at] of Object.entries(last)) {
      if (n >= 40) break; const c = byId.get(cid);
      if (!c || at > cutoff || recent.has(cid) || (await B.sentRecently(cid, "repeat_purchase", 60))) { out.repeat_purchase.skipped++; continue; }
      n++; const r = await send(c, "Time to restock? | PSORI CURE", "Time to restock?", `Hello ${first(c)},\n\nIt has been a while since your last order. If you would like to reorder your favourites, we are here.`, B.site() + "/", "Visit the shop");
      await B.logSend(cid, "repeat_purchase", at, r.ok ? "sent" : "failed"); r.ok ? out.repeat_purchase.sent++ : out.repeat_purchase.skipped++;
    }
  }
  return json(200, out);
};
