// Logged-in customer: profile, addresses, wishlist, saved cart and own orders.
// GET returns everything. POST { action, ... } changes one thing. Customers only ever see their own data.
const { json, sb, rpc, enc, readBody, str, dbError, getUser, getCustomer, UUID, SLUG } = require("./_lib");

async function overview(user, me) {
  if (!me) return { user: { email: user.email }, customer: null, needs_profile: true };
  const [addr, orders, wish, cart] = await Promise.all([
    sb("/rest/v1/customer_addresses?select=id,label,line1,city,province,postal_code,country,is_default&customer_id=eq." + me.id + "&order=is_default.desc"),
    sb("/rest/v1/orders?select=order_number,status,payment_status,payment_method,subtotal,shipping_fee,discount_total,total,currency,created_at,items:order_items(product_id,product_name,quantity,unit_price,line_total),shipments(courier,tracking_number,status)&customer_id=eq." + me.id + "&order=created_at.desc&limit=50"),
    sb("/rest/v1/wishlist_items?select=product_id,created_at&customer_id=eq." + me.id + "&order=created_at.desc"),
    sb("/rest/v1/carts?select=id,items:cart_items(product_id,variant_id,quantity)&customer_id=eq." + me.id + "&status=eq.active&order=updated_at.desc&limit=1")
  ]);
  return {
    user: { email: user.email }, customer: { name: me.full_name, phone: me.phone, email: me.email },
    addresses: addr.data || [], orders: orders.data || [], wishlist: (wish.data || []).map(w => w.product_id),
    cart: (cart.data && cart.data[0] && cart.data[0].items) || []
  };
}

exports.handler = async (event) => {
  const user = await getUser(event);
  if (!user) return json(401, { error: "Please log in." });
  let me = await getCustomer(user);
  if (event.httpMethod === "GET") return json(200, await overview(user, me));
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });

  const b = readBody(event) || {};
  const action = str(b.action, 30);

  if (action === "profile.save") {
    const r = await rpc("ensure_customer", { p_auth: user.id, p_email: user.email || "", p_verified: !!user.email_confirmed_at, p_name: str(b.name, 100), p_phone: str(b.phone, 20) });
    if (!r.ok) return dbError(r);
    return json(200, await overview(user, await getCustomer(user)));
  }
  if (!me) return json(400, { error: "Please complete your profile first (name and phone number)." });

  if (action === "address.add") {
    const line1 = str(b.line1, 200), city = str(b.city, 80);
    if (line1.length < 5) return json(400, { error: "Please enter your full address." });
    if (city.length < 2) return json(400, { error: "Please enter your city." });
    const count = await sb("/rest/v1/customer_addresses?select=id&customer_id=eq." + me.id);
    if (count.ok && count.data.length >= 10) return json(400, { error: "You can save up to 10 addresses." });
    const isDefault = !!b.is_default || (count.ok && count.data.length === 0);
    if (isDefault) await sb("/rest/v1/customer_addresses?customer_id=eq." + me.id, { method: "PATCH", body: { is_default: false } });
    const r = await sb("/rest/v1/customer_addresses", { method: "POST", prefer: "return=representation",
      body: { customer_id: me.id, label: str(b.label, 40) || null, line1, city, province: str(b.province, 80) || null, postal_code: str(b.postal_code, 12) || null, is_default: isDefault } });
    return r.ok ? json(201, r.data[0]) : dbError(r);
  }
  if (action === "address.delete") {
    if (!UUID.test(b.id || "")) return json(400, { error: "Invalid address." });
    const r = await sb("/rest/v1/customer_addresses?id=eq." + b.id + "&customer_id=eq." + me.id, { method: "DELETE" });
    return r.ok ? json(200, { ok: true }) : dbError(r);
  }

  if (action === "wishlist.add" || action === "wishlist.remove") {
    if (!SLUG.test(b.product_id || "")) return json(400, { error: "Invalid product." });
    const r = action === "wishlist.add"
      ? await sb("/rest/v1/wishlist_items?on_conflict=customer_id,product_id", { method: "POST", prefer: "resolution=ignore-duplicates", body: { customer_id: me.id, product_id: b.product_id } })
      : await sb("/rest/v1/wishlist_items?customer_id=eq." + me.id + "&product_id=eq." + enc(b.product_id), { method: "DELETE" });
    if (!r.ok) return r.status === 409 || (r.data && r.data.code === "23503") ? json(400, { error: "This product was not found." }) : dbError(r);
    return json(200, { ok: true });
  }

  if (action === "cart.save") {
    const items = Array.isArray(b.items) ? b.items : [];
    if (items.length > 20) return json(400, { error: "Too many items in the cart." });
    const clean = [];
    for (const i of items) {
      const q = Number(i && i.quantity);
      if (!i || !SLUG.test(i.product_id || "") || !Number.isInteger(q) || q < 1 || q > 20) return json(400, { error: "Invalid cart item." });
      clean.push({ product_id: i.product_id, quantity: q });
    }
    let cart = await sb("/rest/v1/carts?select=id&customer_id=eq." + me.id + "&status=eq.active&order=updated_at.desc&limit=1");
    let cartId = cart.ok && cart.data[0] && cart.data[0].id;
    if (!cartId) {
      const c = await sb("/rest/v1/carts", { method: "POST", prefer: "return=representation", body: { customer_id: me.id } });
      if (!c.ok) return dbError(c);
      cartId = c.data[0].id;
    } else {
      await sb("/rest/v1/carts?id=eq." + cartId, { method: "PATCH", body: { status: "active" } }); // touches updated_at
    }
    const del = await sb("/rest/v1/cart_items?cart_id=eq." + cartId, { method: "DELETE" });
    if (!del.ok) return dbError(del);
    if (clean.length) {
      const ins = await sb("/rest/v1/cart_items", { method: "POST", body: clean.map(i => ({ cart_id: cartId, ...i })) });
      if (!ins.ok) return ins.data && ins.data.code === "23503" ? json(400, { error: "One of the products is no longer available." }) : dbError(ins);
    }
    return json(200, { ok: true });
  }

  return json(400, { error: "Unknown action." });
};
