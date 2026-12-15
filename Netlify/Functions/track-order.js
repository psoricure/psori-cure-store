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
  // extra details (online payment, delivery estimate); skipped quietly if the new columns are not there yet
  const out = { ...r.data };
  if (out.order_number) {
    const x = await sb("/rest/v1/orders?select=payment_provider,payment_status,est_delivery,ship_country&order_number=eq." + enc(out.order_number));
    if (x.ok && x.data && x.data[0]) Object.assign(out, { payment_provider: x.data[0].payment_provider, payment_status: x.data[0].payment_status || out.payment_status, est_delivery: x.data[0].est_delivery, ship_country: x.data[0].ship_country });
  }
  return json(200, out);
};
