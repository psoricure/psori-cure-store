// Staff only. Send the staff member's Supabase login token as: Authorization: Bearer <token>
// Simple endpoint to change an order's status and/or payment status. The admin page uses /api/admin-orders.
const { json, sb, readBody, str, getStaff, log, enc } = require("./_lib");
const { ALL_STATUS, PAY, ORDER_NO, setStatus } = require("./_orders");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  const st = await getStaff(event);
  if (st.error) return st.error;
  const { user, role } = st;

  const b = readBody(event) || {};
  const num = str(b.order_number, 20);
  if (!ORDER_NO.test(num)) return json(400, { error: "Invalid order number." });
  if (b.status === undefined && b.payment_status === undefined) return json(400, { error: "Nothing to update." });
  if (b.status !== undefined && !ALL_STATUS.includes(b.status)) return json(400, { error: "Invalid status." });
  if (b.payment_status !== undefined) {
    if (!PAY.includes(b.payment_status)) return json(400, { error: "Invalid payment status." });
    if (role === "support") return json(403, { error: "Only owners and managers can change payment status." });
  }
  let out = { order_number: num };
  if (b.payment_status !== undefined) {
    const o = await sb("/rest/v1/orders?order_number=eq." + enc(num), { method: "PATCH", prefer: "return=representation", body: { payment_status: b.payment_status } });
    if (!o.ok) return json(500, { error: "Something went wrong. Please try again." });
    if (!o.data || !o.data[0]) return json(404, { error: "Order not found." });
    await sb("/rest/v1/payments?order_id=eq." + enc(o.data[0].id), { method: "PATCH", body: { status: b.payment_status } });
    await log(user.id, role, "order.payment", "order", num, { payment_status: b.payment_status });
    out.payment_status = b.payment_status;
  }
  if (b.status !== undefined) {
    const s = await setStatus(num, b.status, { actorId: user.id, role, actorLabel: user.email, event });
    if (!s.ok) return s.notFound ? json(404, { error: s.error }) : json(500, { error: s.error });
    out.status = b.status; out.payment_status = out.payment_status || s.order.payment_status;
  }
  return json(200, out);
};
