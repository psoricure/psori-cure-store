// Checks the cart and a coupon before ordering. Prices, stock and discount come from the database. Saves nothing.
const { json, rpc, readBody, str, dbError, allowed, tooMany, UUID, SLUG } = require("./_lib");
const { applyShipping, rates, CURRENCIES } = require("./_checkout");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  const b = readBody(event);
  if (!b || !Array.isArray(b.items) || b.items.length < 1 || b.items.length > 20) return json(400, { error: "Your cart is empty or has too many items." });
  const items = [];
  for (const i of b.items) {
    const q = Number(i && i.quantity);
    if (!i || !SLUG.test(i.product_id || "")) return json(400, { error: "Invalid product." });
    if (!Number.isInteger(q) || q < 1 || q > 20) return json(400, { error: "Quantity must be between 1 and 20." });
    if (i.variant_id && !UUID.test(i.variant_id)) return json(400, { error: "Invalid product option." });
    items.push({ product_id: i.product_id, variant_id: i.variant_id || null, quantity: q });
  }
  if (!(await allowed(event, "quote", 60, 600))) return tooMany();
  const r = await rpc("quote_order", { p: { items, coupon_code: str(b.coupon_code, 30) } });
  if (!r.ok) return dbError(r);
  // delivery and tax come from our shipping tables (country, city, free-shipping limit); everything is checked here on the server
  const q = await applyShipping(r.data, { country: str(b.country, 2), city: str(b.city, 80) });
  const cur = str(b.currency, 3).toUpperCase();
  if (cur && cur !== "PKR" && CURRENCIES.includes(cur)) {
    const fx = await rates();
    if (fx && fx.rates[cur]) q.display = { currency: cur, rate: fx.rates[cur], total: Math.round(q.total * fx.rates[cur] * 100) / 100, updated_utc: fx.updated_utc };
  }
  delete q.shipping;
  return json(200, q);
};
