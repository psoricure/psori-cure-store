// Owners and managers only. GET /api/admin-analytics?view=dashboard | report&period=daily|weekly|monthly | products | customers&q= | inventory
// Every number is worked out from the real orders, customers and inventory tables. Nothing is estimated except the clearly labelled stock forecast.
const { json, sb, enc, str, getStaff } = require("./_lib");
const B = require("./_biz");
const S = require("./_shop");

const RANGE = { daily: 30, weekly: 12 * 7, monthly: 365 };
exports.handler = async (event) => {
  if (event.httpMethod !== "GET") return json(405, { error: "Method not allowed." });
  const st = await getStaff(event); if (st.error) return st.error;
  if (!["owner", "manager"].includes(st.role)) return json(403, { error: "Only owners and managers can see business reports." });
  const q = event.queryStringParameters || {}, view = str(q.view, 20) || "dashboard";
  const days = (n) => B.pkDay0(B.pkDate(Date.now() - (n - 1) * 86400000));

  if (view === "dashboard") {
    const orders = await B.fetchOrders(days(90)); if (!orders) return json(503, { error: "Orders are not available right now." });
    const t0 = Date.parse(B.pkDay0(B.pkDate(Date.now()))), within = (ms) => orders.filter((o) => Date.parse(o.created_at) >= ms);
    const [inv, cust, act, newCust] = await Promise.all([B.inventory(orders), sb("/rest/v1/customers?select=id&limit=5000"), sb("/rest/v1/activity_logs?select=actor_role,action,entity,entity_id,created_at&order=created_at.desc&limit=12"), sb("/rest/v1/customers?select=id&created_at=gte." + enc(days(30)) + "&limit=5000")]);
    const d30 = within(Date.parse(days(30)));
    return json(200, { generated: new Date().toISOString(), today: B.kpis(within(t0)), week: B.kpis(within(Date.parse(days(7)))), month: B.kpis(d30), all: B.kpis(orders), window_days: 90,
      customers: { total: S.rows(cust).length, new_30d: S.rows(newCust).length }, trend: B.series(within(Date.parse(days(14))), "daily"),
      best_sellers: B.products(d30).slice(0, 5), low_stock: inv.filter((x) => x.status === "low" || x.status === "out"), unconfirmed_stock: inv.filter((x) => x.status === "not_confirmed").length,
      recent_orders: orders.slice(0, 8).map((o) => ({ order_number: o.order_number, status: o.status, total: B.money0(o.total), created_at: o.created_at, city: o.ship_city })),
      activity: S.rows(act).map((a) => ({ who: a.actor_role || "system", action: a.action, entity: a.entity, id: a.entity_id, at: a.created_at })) });
  }
  if (view === "report") {
    const period = ["daily", "weekly", "monthly"].includes(q.period) ? q.period : "daily", from = days(RANGE[period]);
    const orders = await B.fetchOrders(from); if (!orders) return json(503, { error: "Orders are not available right now." });
    return json(200, { period, from: B.pkDate(from), to: B.pkDate(Date.now()), totals: B.kpis(orders), series: B.series(orders, period), products: B.products(orders), customers: B.customers(orders), cancellations: await B.cancellations(orders), inventory: await B.inventory(orders) });
  }
  if (view === "products") { const n = Math.min(Math.max(Number(q.days) || 30, 7), 365), orders = await B.fetchOrders(days(n)); if (!orders) return json(503, { error: "Orders are not available right now." }); return json(200, { days: n, products: B.products(orders), inventory: await B.inventory(orders) }); }
  if (view === "inventory") { const orders = await B.fetchOrders(days(30)); return json(200, { inventory: await B.inventory(orders || []) }); }
  if (view === "customers") {
    const term = str(q.q, 60).toLowerCase(), [c, p, o] = await Promise.all([sb("/rest/v1/customers?select=id,full_name,email,phone,created_at&order=created_at.desc&limit=500"), sb("/rest/v1/customer_preferences?select=customer_id,marketing_consent,notify_email,notify_whatsapp&limit=2000"), B.fetchOrders(null)]);
    const pref = Object.fromEntries(S.rows(p).map((x) => [String(x.customer_id), x])), cnt = {}, spent = {};
    for (const x of o || []) if (x.customer_id && !B.LOST.includes(x.status)) { cnt[x.customer_id] = (cnt[x.customer_id] || 0) + 1; spent[x.customer_id] = (spent[x.customer_id] || 0) + Number(x.total || 0); }
    const list = S.rows(c).filter((x) => !term || [x.full_name, x.email, x.phone].some((v) => String(v || "").toLowerCase().includes(term))).slice(0, 200)
      .map((x) => ({ id: x.id, name: x.full_name, email: x.email, phone: x.phone, joined: x.created_at, orders: cnt[x.id] || 0, spent: B.money0(spent[x.id]), marketing: !!(pref[x.id] && pref[x.id].marketing_consent), email_ok: !!(pref[x.id] && pref[x.id].notify_email), whatsapp_ok: !!(pref[x.id] && pref[x.id].notify_whatsapp) }));
    return json(200, { customers: list, total: S.rows(c).length });
  }
  return json(400, { error: "Unknown view." });
};
