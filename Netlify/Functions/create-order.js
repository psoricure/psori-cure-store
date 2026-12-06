const { json, rpc, readBody, str, dbError } = require("./_lib");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  const b = readBody(event);
  if (!b) return json(400, { error: "Invalid request." });
  if (!Array.isArray(b.items) || b.items.length < 1 || b.items.length > 20) return json(400, { error: "Your cart is empty or has too many items." });

  const items = [];
  for (const i of b.items) {
    const q = Number(i && i.quantity);
    if (!i || !/^[a-z0-9-]{1,64}$/.test(i.product_id || "")) return json(400, { error: "Invalid product." });
    if (!Number.isInteger(q) || q < 1 || q > 20) return json(400, { error: "Quantity must be between 1 and 20." });
    if (i.variant_id && !UUID.test(i.variant_id)) return json(400, { error: "Invalid product option." });
    items.push({ product_id: i.product_id, variant_id: i.variant_id || null, quantity: q });
  }
  const c = b.customer || {}, a = b.address || {};
  // Only these fields are forwarded. Any price, total, discount or payment status sent by the browser is ignored.
  const payload = {
    customer: { name: str(c.name, 100), phone: str(c.phone, 20), email: str(c.email, 120) },
    address: { line1: str(a.line1, 200), city: str(a.city, 80), province: str(a.province, 80), postal_code: str(a.postal_code, 12) },
    items, payment_method: str(b.payment_method || "cod", 20), coupon_code: str(b.coupon_code, 30), notes: str(b.notes, 300)
  };
  const r = await rpc("place_order", { p: payload });
  return r.ok ? json(201, r.data) : dbError(r);
};
