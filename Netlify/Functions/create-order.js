const { json, rpc, sb, readBody, str, dbError, allowed, tooMany, getUser, getCustomer, UUID, SLUG } = require("./_lib");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  const b = readBody(event);
  if (!b) return json(400, { error: "Invalid request." });
  if (b.website) return json(400, { error: "Invalid request." }); // hidden form field that only bots fill in
  if (!Array.isArray(b.items) || b.items.length < 1 || b.items.length > 20) return json(400, { error: "Your cart is empty or has too many items." });
  if (!(await allowed(event, "order", 8, 3600))) return tooMany();

  const items = [];
  for (const i of b.items) {
    const q = Number(i && i.quantity);
    if (!i || !SLUG.test(i.product_id || "")) return json(400, { error: "Invalid product." });
    if (!Number.isInteger(q) || q < 1 || q > 20) return json(400, { error: "Quantity must be between 1 and 20." });
    if (i.variant_id && !UUID.test(i.variant_id)) return json(400, { error: "Invalid product option." });
    items.push({ product_id: i.product_id, variant_id: i.variant_id || null, quantity: q });
  }
  const c = b.customer || {}, a = b.address || {};
  const customer = { name: str(c.name, 100), phone: str(c.phone, 20), email: str(c.email, 120) };

  // Logged-in customers: the order always goes on their own account (their saved phone number).
  const user = await getUser(event);
  const me = user ? await getCustomer(user) : null;
  if (me) { customer.phone = me.phone; if (!customer.email) customer.email = me.email || ""; }

  // Only these fields are forwarded. Any price, total, discount or payment status sent by the browser is ignored.
  const payload = {
    customer,
    address: { line1: str(a.line1, 200), city: str(a.city, 80), province: str(a.province, 80), postal_code: str(a.postal_code, 12) },
    items, payment_method: str(b.payment_method || "cod", 20), coupon_code: str(b.coupon_code, 30), notes: str(b.notes, 300)
  };
  const r = await rpc("place_order", { p: payload });
  if (!r.ok) return dbError(r);
  if (me) await sb("/rest/v1/carts?customer_id=eq." + me.id + "&status=eq.active", { method: "PATCH", body: { status: "converted" } });
  return json(201, r.data);
};
