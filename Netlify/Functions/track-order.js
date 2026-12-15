const { json, rpc, sb, enc, readBody, str, dbError, allowed, tooMany } = require("./_lib");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  const b = readBody(event);
  const num = str(b && b.order_number, 20), phone = str(b && b.phone, 20);
  if (!num || !phone) return json(400, { error: "Please enter your order number and phone number." });
  if (!(await allowed(event, "track", 20, 600))) return tooMany();
  const r = await rpc("track_order", { p_number: num, p_phone: phone });
  if (!r.ok) return dbError(r);
  if (!r.data) return json(404, { error: "We could not find an order with those details." });
  // extra details (products, dates, timeline); each part is skipped quietly if its table is not there yet
  const out = { ...r.data };
  if (out.order_number) {
    const n = enc(out.order_number);
    const cols = "payment_provider,payment_status,est_delivery,ship_country,created_at,items:order_items(product_name,quantity,line_total),shipments(courier,tracking_number,tracking_url)";
    let x = await sb("/rest/v1/orders?select=" + cols + "&order_number=eq." + n);
    if (!x.ok) x = await sb("/rest/v1/orders?select=payment_status,created_at,items:order_items(product_name,quantity,line_total),shipments(courier,tracking_number)&order_number=eq." + n);
    if (!x.ok) x = await sb("/rest/v1/orders?select=payment_provider,payment_status,est_delivery,ship_country&order_number=eq." + n);
    const o = x.ok && x.data && x.data[0];
    if (o) {
      Object.assign(out, { payment_provider: o.payment_provider, payment_status: o.payment_status || out.payment_status, est_delivery: o.est_delivery, ship_country: o.ship_country,
        created_at: o.created_at || out.created_at, items: o.items || out.items || [] });
      const sh = (o.shipments || [])[0];
      if (sh) Object.assign(out, { courier: sh.courier || out.courier, tracking_number: sh.tracking_number || out.tracking_number, tracking_url: sh.tracking_url || null });
    }
    const ev = await sb("/rest/v1/order_events?select=status,created_at&order_number=eq." + n + "&order=created_at.asc");
    out.timeline = ev.ok && Array.isArray(ev.data) ? ev.data : [];
    const rq = await sb("/rest/v1/order_requests?select=kind,status,refund_amount&order_number=eq." + n + "&order=created_at.desc&limit=1");
    out.request = rq.ok && rq.data && rq.data[0] ? rq.data[0] : null;
    out.tracking_source = "Updated by our team";
  }
  return json(200, out);
};
