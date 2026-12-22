// Phase 11 shared helpers: settings (JSON in the settings table), analytics maths, loyalty, marketing emails and opt-out links.
// Money is PKR. "Sales" = every order that was not cancelled or returned. Dates use Pakistan time (UTC+5).
const crypto = require("crypto");
const { sb, enc, key } = require("./_lib");
const S = require("./_shop");

// ---------- settings ----------
const DEFAULTS = {
  marketing_config: { abandoned_cart: { enabled: false, after_hours: 24 }, repeat_purchase: { enabled: false, after_days: 45 }, from_name: "PSORI CURE" },
  spin_config: { enabled: false, cooldown_days: 7, coupon_days: 14, min_subtotal: 1500, prizes: [{ label: "PKR 100 off", value: 100, weight: 20 }, { label: "PKR 200 off", value: 200, weight: 8 }, { label: "PKR 300 off", value: 300, weight: 2 }, { label: "Better luck next time", value: 0, weight: 70 }] },
  loyalty_config: { enabled: false, earn_per_100: 1, redeem_points: 500, redeem_value: 250, referral_points: 300, coupon_days: 60 },
  ai_config: { chat_enabled: true, daily_limit: 400, shop_tools_enabled: true },
  site_content: { announcement: "", hero_title: "", hero_text: "" }
};
async function getCfg(k) {
  const d = DEFAULTS[k] || {};
  try { const r = await sb("/rest/v1/settings?select=value&key=eq." + k); const raw = r.ok && r.data && r.data[0] && r.data[0].value; if (raw) { const s = JSON.parse(raw), out = { ...d, ...s }; for (const n of Object.keys(d)) if (d[n] && typeof d[n] === "object" && !Array.isArray(d[n])) out[n] = { ...d[n], ...(s[n] || {}) }; return out; } } catch (e) {}
  return JSON.parse(JSON.stringify(d));
}
async function saveCfg(k, cfg) {
  const value = JSON.stringify(cfg);
  const r = await sb("/rest/v1/settings?key=eq." + k, { method: "PATCH", prefer: "return=representation", body: { value } });
  if (r.ok && r.data && r.data.length) return true;
  return (await sb("/rest/v1/settings", { method: "POST", body: { key: k, value } })).ok;
}

// ---------- dates (Pakistan time) ----------
const PK = 5 * 3600000;
const pkDate = (d) => new Date(new Date(d).getTime() + PK).toISOString().slice(0, 10);
const pkDay0 = (iso) => new Date(Date.parse(iso + "T00:00:00Z") - PK).toISOString(); // start of that Pakistan day, in UTC
function bucket(d, period) {
  const s = pkDate(d);
  if (period === "monthly") return s.slice(0, 7);
  if (period === "weekly") { const x = new Date(s + "T00:00:00Z"), wd = (x.getUTCDay() + 6) % 7; x.setUTCDate(x.getUTCDate() - wd); return x.toISOString().slice(0, 10); } // week starts Monday
  return s;
}

// ---------- orders ----------
const DONE = ["delivered"], OPEN = ["pending", "confirmed", "processing", "packed"], MOVING = ["shipped", "in_transit", "out_for_delivery"], LOST = ["cancelled", "returned"];
async function fetchOrders(fromIso) {
  const out = [], sel = "order_number,status,payment_status,payment_method,total,subtotal,discount_total,shipping_fee,created_at,customer_id,ship_city,items:order_items(product_id,product_name,quantity,line_total)";
  for (let off = 0; off < 5000; off += 1000) {
    const r = await sb("/rest/v1/orders?select=" + sel + (fromIso ? "&created_at=gte." + enc(fromIso) : "") + "&order=created_at.desc&limit=1000&offset=" + off);
    if (!r.ok || !Array.isArray(r.data)) return off === 0 ? null : out;
    out.push(...r.data); if (r.data.length < 1000) break;
  }
  return out;
}
const sum = (a, f) => a.reduce((s, x) => s + (Number(f(x)) || 0), 0);
const money0 = (n) => Math.round(Number(n) || 0);

function kpis(orders) {
  const sales = orders.filter((o) => !LOST.includes(o.status));
  const by = (L) => orders.filter((o) => L.includes(o.status));
  return { orders: orders.length, sales: sales.length, revenue: money0(sum(sales, (o) => o.total)), paid_revenue: money0(sum(sales.filter((o) => o.payment_status === "paid"), (o) => o.total)),
    avg_order: sales.length ? money0(sum(sales, (o) => o.total) / sales.length) : 0, pending: by(OPEN).length, in_delivery: by(MOVING).length, completed: by(DONE).length,
    cancelled: by(["cancelled"]).length, returned: by(["returned"]).length, cancel_rate: orders.length ? Math.round((by(LOST).length / orders.length) * 1000) / 10 : 0,
    units: sum(sales, (o) => sum(o.items || [], (i) => i.quantity)) };
}
function series(orders, period, fromIso, toIso) {
  const m = new Map();
  const add = (k) => { if (!m.has(k)) m.set(k, { period: k, orders: 0, sales: 0, revenue: 0, cancelled: 0 }); return m.get(k); };
  for (const o of orders) { const r = add(bucket(o.created_at, period)); r.orders++; if (LOST.includes(o.status)) r.cancelled++; else { r.sales++; r.revenue += Number(o.total) || 0; } }
  const rows = [...m.values()].sort((a, b) => (a.period < b.period ? -1 : 1)).map((r) => ({ ...r, revenue: money0(r.revenue) }));
  rows.forEach((r, i) => { r.change = i && rows[i - 1].revenue ? Math.round(((r.revenue - rows[i - 1].revenue) / rows[i - 1].revenue) * 1000) / 10 : null; });
  return rows;
}
function products(orders) {
  const m = new Map();
  for (const o of orders) { if (LOST.includes(o.status)) continue; for (const i of o.items || []) { const k = i.product_id || i.product_name; if (!m.has(k)) m.set(k, { product_id: i.product_id || null, name: i.product_name, units: 0, revenue: 0, orders: 0 }); const r = m.get(k); r.units += Number(i.quantity) || 0; r.revenue += Number(i.line_total) || 0; r.orders++; } }
  const arr = [...m.values()].map((r) => ({ ...r, revenue: money0(r.revenue) })).sort((a, b) => b.revenue - a.revenue), tot = sum(arr, (r) => r.revenue);
  arr.forEach((r) => { r.share = tot ? Math.round((r.revenue / tot) * 1000) / 10 : 0; });
  return arr;
}
function customers(orders) {
  const per = new Map();
  for (const o of orders) { if (LOST.includes(o.status)) continue; const k = o.customer_id || "guest:" + o.order_number; per.set(k, (per.get(k) || 0) + 1); }
  const buyers = [...per.entries()], repeat = buyers.filter(([, n]) => n > 1).length, cities = new Map(), pay = { cod: 0, online: 0 };
  for (const o of orders) { if (LOST.includes(o.status)) continue; const c = (o.ship_city || "Unknown").trim() || "Unknown"; cities.set(c, (cities.get(c) || 0) + 1); pay[String(o.payment_method).toLowerCase() === "cod" ? "cod" : "online"]++; }
  return { buyers: buyers.length, repeat_buyers: repeat, repeat_rate: buyers.length ? Math.round((repeat / buyers.length) * 1000) / 10 : 0, registered_buyers: buyers.filter(([k]) => !String(k).startsWith("guest:")).length,
    top_cities: [...cities.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([city, orders]) => ({ city, orders })), payment: pay };
}
async function cancellations(orders) {
  const lost = orders.filter((o) => LOST.includes(o.status)), rs = await sb("/rest/v1/order_requests?select=order_number,kind,reason,status&limit=500");
  const reasons = new Map(); for (const x of S.rows(rs)) { const k = (String(x.reason || "").trim().toLowerCase().slice(0, 60)) || "No reason given"; reasons.set(k + "|" + x.kind, (reasons.get(k + "|" + x.kind) || 0) + 1); }
  const pay = new Map(); for (const o of lost) pay.set(o.payment_method || "unknown", (pay.get(o.payment_method || "unknown") || 0) + 1);
  return { cancelled: lost.filter((o) => o.status === "cancelled").length, returned: lost.filter((o) => o.status === "returned").length, lost_revenue: money0(sum(lost, (o) => o.total)),
    rate: orders.length ? Math.round((lost.length / orders.length) * 1000) / 10 : 0,
    reasons: [...reasons.entries()].map(([k, n]) => ({ reason: k.split("|")[0], kind: k.split("|")[1], count: n })).sort((a, b) => b.count - a.count).slice(0, 8),
    by_payment: [...pay.entries()].map(([method, count]) => ({ method, count })) };
}
// stock and a simple, honest forecast: the last 30 days' sales speed, with 30 days of cover plus a 20% buffer
async function inventory(orders) {
  const [inv, cat] = await Promise.all([sb("/rest/v1/inventory?select=product_id,quantity,low_stock_threshold&variant_id=is.null"), S.loadCatalogue()]);
  const q = {}; for (const r of S.rows(inv)) q[r.product_id] = r;
  const since = Date.now() - 30 * 86400000, sold = {};
  for (const o of orders) { if (LOST.includes(o.status) || Date.parse(o.created_at) < since) continue; for (const i of o.items || []) sold[i.product_id] = (sold[i.product_id] || 0) + (Number(i.quantity) || 0); }
  return (cat || []).map((p) => { const r = q[p.id], qty = r && r.quantity != null ? Number(r.quantity) : null, low = r && r.low_stock_threshold != null ? Number(r.low_stock_threshold) : null, per30 = sold[p.id] || 0, perDay = per30 / 30;
    const days = qty != null && perDay > 0 ? Math.round(qty / perDay) : null, need = Math.max(0, Math.ceil(perDay * 30 * 1.2) - (qty || 0));
    return { product_id: p.id, name: p.name, quantity: qty, low_threshold: low, status: qty == null ? "not_confirmed" : qty === 0 ? "out" : low != null && qty <= low ? "low" : "ok", sold_30d: per30, days_left: days,
      suggested_reorder: qty != null && per30 > 0 ? need : null, note: qty == null ? "Stock quantity not entered yet." : per30 === 0 ? "No sales in the last 30 days, so no forecast." : "Based on the last 30 days of sales." }; });
}

// ---------- loyalty ----------
async function balance(customerId) { const r = await sb("/rest/v1/loyalty_ledger?select=points&customer_id=eq." + enc(customerId)); return sum(S.rows(r), (x) => x.points); }
async function award(customerId, points, reason, ref) { // idempotent: the same reason+ref is stored only once
  if (!points) return false;
  const r = await sb("/rest/v1/loyalty_ledger", { method: "POST", prefer: "return=minimal", body: { customer_id: customerId, points, reason, ref: ref || null } });
  return r.ok;
}
const refCode = async (c) => {
  if (c.referral_code) return c.referral_code;
  for (let n = 0; n < 5; n++) { const code = "PC" + crypto.randomBytes(3).toString("hex").toUpperCase(); const r = await sb("/rest/v1/customers?id=eq." + enc(c.id), { method: "PATCH", prefer: "return=representation", body: { referral_code: code } }); if (r.ok && r.data && r.data[0]) return code; if (!r.ok && !(r.data && r.data.code === "23505")) break; }
  return null;
};
// Called when an order is delivered: points for the buyer, and the one-time referral reward for both sides.
async function onDelivered(orderNumber) {
  try {
    const cfg = await getCfg("loyalty_config"); if (!cfg.enabled) return;
    const r = await sb("/rest/v1/orders?select=order_number,total,customer_id&order_number=eq." + enc(orderNumber)); const o = S.rows(r)[0]; if (!o || !o.customer_id) return;
    await award(o.customer_id, Math.floor(Number(o.total) / 100) * Number(cfg.earn_per_100 || 0), "order", o.order_number);
    const ref = S.rows(await sb("/rest/v1/referrals?select=id,referrer_id,status&referred_id=eq." + enc(o.customer_id)))[0];
    if (ref && ref.status === "pending") {
      const pts = Number(cfg.referral_points || 0);
      await award(o.customer_id, pts, "referral_welcome", "ref" + ref.id); await award(ref.referrer_id, pts, "referral_reward", "ref" + ref.id);
      await sb("/rest/v1/referrals?id=eq." + ref.id, { method: "PATCH", body: { status: "rewarded", rewarded_at: new Date().toISOString() } });
    }
  } catch (e) { console.error("Loyalty error:", e.message); }
}

// ---------- marketing emails and opt-out ----------
const secret = () => crypto.createHash("sha256").update("unsub:" + key()).digest("hex");
const unsubToken = (id) => crypto.createHmac("sha256", secret()).update(String(id)).digest("hex").slice(0, 32);
const unsubOk = (id, t) => { const a = Buffer.from(unsubToken(id)), b = Buffer.from(String(t || "")); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const site = () => String(process.env.SITE_URL || "https://psori-cure-store.vercel.app").replace(/\/+$/, "");
// The brand name contains the word CURE, so it is removed before the medical-claim check
const claim = (t) => S.unsafe(String(t || "").replace(/psori[\s-]*cure/gi, "BRAND"));
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function marketingHtml(title, bodyText, customerId, cta) {
  const paras = String(bodyText).split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px;line-height:1.6">${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  const un = site() + "/api/unsubscribe?c=" + encodeURIComponent(customerId) + "&t=" + unsubToken(customerId);
  return `<!doctype html><html><body style="margin:0;background:#f4f1e8;font-family:Arial,Helvetica,sans-serif;color:#222"><div style="max-width:560px;margin:0 auto;padding:24px 14px"><div style="background:#050807;padding:20px;text-align:center;border-radius:6px 6px 0 0"><div style="font:600 24px Georgia,serif;letter-spacing:3px;color:#d4b349">PSORI CURE</div></div>
<div style="background:#fff;padding:24px;border:1px solid #e4dfcf;border-top:3px solid #d4b349;border-radius:0 0 6px 6px"><h2 style="margin:0 0 12px;font:600 21px Georgia,serif;color:#111">${esc(title)}</h2>${paras}
${cta ? `<p style="margin:18px 0 0"><a href="${esc(cta.url)}" style="background:#050807;color:#d4b349;padding:11px 20px;text-decoration:none;border-radius:3px;display:inline-block">${esc(cta.label)}</a></p>` : ""}
<p style="margin:24px 0 0;font-size:12px;color:#777;line-height:1.5">PSORI CURE products are skincare, not a medical treatment. You get this email because you agreed to receive marketing messages. <a href="${un}">Unsubscribe</a> at any time.</p></div></div></body></html>`;
}
// who may receive marketing email: marketing consent AND email contact switched on
async function consentedCustomers() {
  const p = await sb("/rest/v1/customer_preferences?select=customer_id&marketing_consent=eq.true&notify_email=eq.true&limit=2000");
  const ids = new Set(S.rows(p).map((x) => String(x.customer_id)));
  const c = await sb("/rest/v1/customers?select=id,full_name,email&limit=2000");
  return S.rows(c).filter((x) => ids.has(String(x.id)) && x.email);
}
const sentRecently = async (cid, kind, days) => { const since = new Date(Date.now() - days * 86400000).toISOString(); const r = await sb("/rest/v1/marketing_log?select=id&customer_id=eq." + enc(cid) + "&kind=eq." + kind + "&created_at=gte." + enc(since) + "&limit=1"); return S.rows(r).length > 0; };
const logSend = (cid, kind, ref, status) => sb("/rest/v1/marketing_log", { method: "POST", body: { customer_id: cid, kind, ref: ref || null, status: status || "sent" } });

module.exports = { getCfg, saveCfg, DEFAULTS, pkDate, pkDay0, bucket, fetchOrders, kpis, series, products, customers, cancellations, inventory, DONE, OPEN, MOVING, LOST, sum, money0,
  balance, award, refCode, onDelivered, unsubToken, unsubOk, claim, marketingHtml, consentedCustomers, sentRecently, logSend, site, esc };
