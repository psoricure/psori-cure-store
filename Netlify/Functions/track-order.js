const { json, rpc, readBody, str, dbError, allowed, tooMany } = require("./_lib");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  const b = readBody(event);
  const num = str(b && b.order_number, 20), phone = str(b && b.phone, 20);
  if (!num || !phone) return json(400, { error: "Please enter your order number and phone number." });
  if (!(await allowed(event, "track", 20, 600))) return tooMany();
  const r = await rpc("track_order", { p_number: num, p_phone: phone });
  if (!r.ok) return dbError(r);
  if (!r.data) return json(404, { error: "We could not find an order with those details." });
  return json(200, r.data);
};
