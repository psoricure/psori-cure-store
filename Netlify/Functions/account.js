// Logged-in customer: profile, addresses, wishlist, saved cart, own orders, settings and deletion request.
// GET returns everything. POST { action, ... } changes one thing. Customers only ever see their own data.
const { json, sb, rpc, enc, readBody, str, dbError, getUser, getCustomer, allowed, tooMany, log, UUID, SLUG } = require("./_lib");

const PHONE = /^\+?[0-9 -]{10,18}$/;
const PREF_DEFAULTS = { notify_order_updates: true, notify_whatsapp: true, notify_email: true, notify_promotions: false, marketing_consent: false, anonymous_reviews: false };
const PREF_FIELDS = Object.keys(PREF_DEFAULTS);
const list = (r) => (r && r.ok && Array.isArray(r.data) ? r.data : []);

const ORDER_BASE = "order_number,status,payment_status,payment_method,subtotal,shipping_fee,discount_total,total,currency,created_at,items:order_items(product_id,product_name,quantity,unit_price,line_total),shipments(courier,tracking_number,status)";
const ORDER_SHIP = ",ship_name,ship_phone,ship_line1,ship_city,ship_province,ship_postal";

async function overview(user, me) {
  const verified = !!user.email_confirmed_at;
  if (!me) return { user: { email: user.email }, customer: null, needs_profile: true, email_verified: verified };
  const q = "&customer_id=eq." + me.id;
  const ordersQ = (cols) => sb("/rest/v1/orders?select=" + cols + q + "&order=created_at.desc&limit=50");
  const [addr, wish, cart, prefs, del] = await Promise.all([
    sb("/rest/v1/customer_addresses?select=id,label,line1,city,province,postal_code,country,is_default" + q + "&order=is_default.desc"),
    sb("/rest/v1/wishlist_items?select=product_id,created_at" + q + "&order=created_at.desc"),
    sb("/rest/v1/carts?select=id,items:cart_items(product_id,variant_id,quantity)" + q + "&status=eq.active&order=updated_at.desc&limit=1"),
    sb("/rest/v1/customer_preferences?select=" + PREF_FIELDS.join(",") + q),
    sb("/rest/v1/account_deletion_requests?select=id,status,requested_at" + q + "&order=requested_at.desc&limit=1")
  ]);
  // Delivery address columns are included when they exist; if not, the order list still works without them.
  let orders = await ordersQ(ORDER_BASE.replace("shipments(courier,tracking_number,status)", "shipments(courier,tracking_number,tracking_url,status)") + ORDER_SHIP);
  if (!orders.ok) orders = await ordersQ(ORDER_BASE + ORDER_SHIP);
  if (!orders.ok) orders = await ordersQ(ORDER_BASE);
  // timeline and requests for these orders (skipped quietly if the Phase 7 tables are not there yet)
  const nums = list(orders).map(o => o.order_number);
  if (nums.length) {
    const inList = "in.(" + nums.map(enc).join(",") + ")";
    const [ev, rq] = await Promise.all([
      sb("/rest/v1/order_events?select=order_number,status,created_at&order_number=" + inList + "&order=created_at.asc"),
      sb("/rest/v1/order_requests?select=order_number,kind,status,refund_amount,created_at&order_number=" + inList + "&order=created_at.desc")
    ]);
    for (const o of list(orders)) {
      o.events = list(ev).filter(e => e.order_number === o.order_number).map(e => ({ status: e.status, created_at: e.created_at }));
      o.request = list(rq).find(x => x.order_number === o.order_number) || null;
    }
  }
  return {
    user: { email: user.email }, email_verified: verified,
    customer: { name: me.full_name, phone: me.phone, email: me.email },
    addresses: list(addr), orders: list(orders), wishlist: list(wish).map(w => w.product_id),
    cart: (list(cart)[0] && list(cart)[0].items) || [],
    prefs: { ...PREF_DEFAULTS, ...(list(prefs)[0] || {}) }, prefs_available: prefs.ok,
    deletion: list(del)[0] || null, deletion_available: del.ok
  };
}

exports.handler = async (event) => {
  const user = await getUser(event);
  if (!user) return json(401, { error: "Please log in." });
  let me = await getCustomer(user);
  // A customer who confirmed their email by link has no shop profile yet: create it from the signup details.
  if (!me && user.user_metadata && user.user_metadata.full_name && user.user_metadata.phone) {
    const r = await rpc("ensure_customer", { p_auth: user.id, p_email: user.email || "", p_verified: !!user.email_confirmed_at, p_name: String(user.user_metadata.full_name).slice(0, 100), p_phone: String(user.user_metadata.phone).slice(0, 20) });
    if (r.ok) me = await getCustomer(user);
  }
  if (event.httpMethod === "GET") return json(200, await overview(user, me));
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  if (!(await allowed(event, "account", 80, 600))) return tooMany();

  const b = readBody(event) || {};
  const action = str(b.action, 30);

  if (action === "profile.save") {
    const r = await rpc("ensure_customer", { p_auth: user.id, p_email: user.email || "", p_verified: !!user.email_confirmed_at, p_name: str(b.name, 100), p_phone: str(b.phone, 20) });
    if (!r.ok) return dbError(r);
    return json(200, await overview(user, await getCustomer(user)));
  }
  if (!me) return json(400, { error: "Please complete your profile first (name and phone number)." });

  if (action === "profile.update") {
    const name = str(b.name, 100), phone = str(b.phone, 20);
    if (name.length < 2) return json(400, { error: "Please enter your full name." });
    if (!PHONE.test(phone)) return json(400, { error: "Please enter a valid phone number." });
    const r = await sb("/rest/v1/customers?id=eq." + me.id, { method: "PATCH", body: { full_name: name, phone } });
    if (!r.ok) return r.status === 409 || (r.data && r.data.code === "23505") ? json(400, { error: "This phone number is already used by another account." }) : dbError(r);
    return json(200, await overview(user, await getCustomer(user)));
  }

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
  if (action === "address.default") {
    if (!UUID.test(b.id || "")) return json(400, { error: "Invalid address." });
    const own = await sb("/rest/v1/customer_addresses?select=id&id=eq." + b.id + "&customer_id=eq." + me.id);
    if (!own.ok || !own.data.length) return json(404, { error: "Address not found." });
    await sb("/rest/v1/customer_addresses?customer_id=eq." + me.id, { method: "PATCH", body: { is_default: false } });
    const r = await sb("/rest/v1/customer_addresses?id=eq." + b.id + "&customer_id=eq." + me.id, { method: "PATCH", body: { is_default: true } });
    return r.ok ? json(200, { ok: true }) : dbError(r);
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

  // Notification and privacy settings. Only the known on/off switches are accepted.
  if (action === "prefs.save") {
    const row = { customer_id: me.id, updated_at: new Date().toISOString() };
    for (const f of PREF_FIELDS) row[f] = b[f] === true;
    const r = await sb("/rest/v1/customer_preferences?on_conflict=customer_id", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: row });
    if (!r.ok) return json(500, { error: "Settings could not be saved right now. Please try again later." });
    return json(200, { ok: true, prefs: Object.fromEntries(PREF_FIELDS.map(f => [f, row[f]])) });
  }

  // Account deletion request: staff review it (orders must be kept for our records), then remove the account.
  if (action === "account.delete_request") {
    const open = await sb("/rest/v1/account_deletion_requests?select=id&status=eq.pending&customer_id=eq." + me.id);
    if (!open.ok) return json(500, { error: "This request could not be saved right now. Please message us on WhatsApp." });
    if (open.data.length) return json(200, { ok: true, message: "Your request is already with our team." });
    const r = await sb("/rest/v1/account_deletion_requests", { method: "POST", body: { customer_id: me.id, reason: str(b.reason, 500) || null } });
    if (!r.ok) return dbError(r);
    await log(user.id, "customer", "account.delete_request", "customer", me.id);
    return json(201, { ok: true, message: "We received your request. Our team will review it and contact you." });
  }
  if (action === "account.delete_cancel") {
    const r = await sb("/rest/v1/account_deletion_requests?status=eq.pending&customer_id=eq." + me.id, { method: "PATCH", body: { status: "cancelled", resolved_at: new Date().toISOString() } });
    if (!r.ok) return dbError(r);
    await log(user.id, "customer", "account.delete_cancel", "customer", me.id);
    return json(200, { ok: true });
  }

  return json(400, { error: "Unknown action." });
};
