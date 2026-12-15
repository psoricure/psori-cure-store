const { json, rpc, sb, enc, readBody, str, dbError, allowed, tooMany, getUser, getCustomer, UUID, SLUG, log } = require("./_lib");
const { applyShipping, rates, CURRENCIES, num } = require("./_checkout");
const safepay = require("./_safepay");
const { addEvent } = require("./_orders");
const notify = require("./_notify");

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
  const c = b.customer || {}, a = b.address || {}, bl = b.billing || {};
  const customer = { name: str(c.name, 100), phone: str(c.phone, 20), email: str(c.email, 120) };
  const country = /^[A-Za-z]{2}$/.test(str(a.country || b.country, 2)) ? str(a.country || b.country, 2).toUpperCase() : "PK";
  const method = str(b.payment_method || "cod", 10) === "online" ? "online" : "cod";
  if (method === "online" && !safepay.configured()) return json(400, { error: "Online payment is not available right now. Please choose cash on delivery." });

  // Logged-in customers: the order always goes on their own account (their saved phone number).
  const user = await getUser(event);
  const me = user ? await getCustomer(user) : null;
  if (me) { customer.phone = me.phone; if (!customer.email) customer.email = me.email || ""; }

  const coupon = str(b.coupon_code, 30);
  // 1) price the cart and check we can deliver there BEFORE anything is saved
  const qr = await rpc("quote_order", { p: { items, coupon_code: coupon } });
  if (!qr.ok) return dbError(qr);
  const priced = await applyShipping(qr.data, { country, city: str(a.city, 80) });
  if (priced.shipping_error) return json(400, { error: priced.shipping_error });

  // 2) save the order. Only these fields are forwarded; any price, total or payment status sent by the browser is ignored.
  const payload = {
    customer,
    address: { line1: str(a.line1, 200), city: str(a.city, 80), province: str(a.province, 80), postal_code: str(a.postal_code, 12) },
    items, payment_method: "cod", coupon_code: coupon, notes: str(b.notes, 300)
  };
  const r = await rpc("place_order", { p: payload });
  if (!r.ok) return dbError(r);
  const placed = r.data || {};
  if (me) await sb("/rest/v1/carts?customer_id=eq." + me.id + "&status=eq.active", { method: "PATCH", body: { status: "converted" } });

  // 3) set the final delivery, tax and total on the saved order (same rules as the quote)
  const known = num(placed.total) > 0 && placed.shipping_fee != null ? placed : qr.data;
  const fin = await applyShipping(known, { country, city: str(a.city, 80) });
  const same = bl.same !== false;
  const bill = same ? { name: customer.name, line1: payload.address.line1, city: payload.address.city, province: payload.address.province, postal: payload.address.postal_code, country }
    : { name: str(bl.name, 100) || customer.name, line1: str(bl.line1, 200), city: str(bl.city, 80), province: str(bl.province, 80), postal: str(bl.postal_code, 12),
        country: /^[A-Za-z]{2}$/.test(str(bl.country, 2)) ? str(bl.country, 2).toUpperCase() : country };
  const cur = str(b.currency, 3).toUpperCase();
  let dispRate = null;
  if (cur && cur !== "PKR" && CURRENCIES.includes(cur)) { const fx = await rates(); dispRate = fx && fx.rates[cur] || null; }
  const core = { shipping_fee: fin.shipping_fee, total: fin.total };
  const extra = { ship_country: country, bill_name: bill.name, bill_line1: bill.line1, bill_city: bill.city, bill_province: bill.province, bill_postal: bill.postal, bill_country: bill.country,
    tax_total: num(fin.tax), est_delivery: fin.est_delivery || null, payment_provider: method === "online" ? "safepay" : null,
    display_currency: dispRate ? cur : null, display_rate: dispRate, notify_email: customer.email || null };
  const byNo = "/rest/v1/orders?order_number=eq." + enc(placed.order_number);
  let pr = await sb(byNo, { method: "PATCH", body: { ...core, ...extra } });
  if (!pr.ok) { console.error("Order update failed, retrying with core fields:", pr.status); pr = await sb(byNo, { method: "PATCH", body: core }); }
  if (!pr.ok) console.error("Order total could not be updated:", placed.order_number);
  const out = { ...placed, shipping_fee: fin.shipping_fee, tax: num(fin.tax), tax_label: fin.tax_label, total: fin.total, country,
    est_delivery: fin.est_delivery || "", payment_method: method, payment_status: "pending", international: !!fin.international, customs_note: fin.customs_note || "" };

  // 4) online payment: open Safepay's hosted page
  if (method === "online") {
    await sb(byNo, { method: "PATCH", body: { payment_method: "online" } }); // ignored if the database only allows "cod"
    try {
      const s = await safepay.createSession({ orderNumber: placed.order_number, amount: fin.total, event });
      await sb(byNo, { method: "PATCH", body: { payment_reference: s.token, payment_provider: "safepay" } });
      out.payment_url = s.url;
    } catch (e) {
      console.error("Safepay session failed:", e.message);
      out.payment_error = "We could not open the payment page. Your order is saved and we will contact you on WhatsApp to complete the payment.";
    }
    await log(me ? me.id : null, me ? "customer" : "guest", "order.online_started", "order", placed.order_number, { provider: "safepay" });
  }
  // 5) timeline + confirmation email (a problem here never stops the order)
  await addEvent(placed.order_number, "pending", "Order placed", "system", null);
  const mail = await notify.send("order_placed", placed.order_number, event);
  out.email = mail && mail.status === "sent" ? "sent" : "not_sent";
  return json(201, out);
};
