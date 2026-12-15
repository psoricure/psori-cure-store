// Logged-in customer asks to cancel an order or return a delivered one.
// Body: { order_number, kind: "cancel" | "return", reason }
// A cancellation of an unpaid order that has only just been placed is done straight away; everything else is decided by our team.
const { json, sb, enc, readBody, str, dbError, getUser, getCustomer, allowed, tooMany, log } = require("./_lib");
const { CANCELLABLE, RETURN_DAYS, ORDER_NO, setStatus } = require("./_orders");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  const user = await getUser(event);
  if (!user) return json(401, { error: "Please log in to continue." });
  const me = await getCustomer(user);
  if (!me) return json(403, { error: "Please complete your profile first." });
  if (!(await allowed(event, "orderreq", 10, 3600))) return tooMany();

  const b = readBody(event) || {};
  const num = str(b.order_number, 20), kind = str(b.kind, 10), reason = str(b.reason, 300);
  if (!ORDER_NO.test(num)) return json(400, { error: "Invalid order number." });
  if (!["cancel", "return"].includes(kind)) return json(400, { error: "Please choose cancel or return." });

  const r = await sb("/rest/v1/orders?select=id,status,payment_status,total,created_at&order_number=eq." + enc(num) + "&customer_id=eq." + enc(me.id));
  if (!r.ok) return dbError(r);
  const o = r.data && r.data[0];
  if (!o) return json(404, { error: "We could not find that order on your account." });

  const open = await sb("/rest/v1/order_requests?select=id&order_number=eq." + enc(num) + "&status=eq.pending");
  if (open.ok && open.data && open.data.length) return json(400, { error: "You already have a request waiting for this order. We will reply soon." });

  if (kind === "cancel") {
    if (!CANCELLABLE.includes(o.status)) return json(400, { error: "This order has already been shipped, so it cannot be cancelled. Once it arrives you can ask for a return." });
    if (o.status === "pending" && o.payment_status !== "paid") {
      const s = await setStatus(num, "cancelled", { source: "customer", actorId: me.id, role: "customer", actorLabel: "Customer", note: reason || "Cancelled by customer", event });
      if (!s.ok) return json(500, { error: s.error });
      await sb("/rest/v1/order_requests", { method: "POST", body: { order_number: num, kind, reason: reason || null, status: "approved", requested_by: "customer", resolved_at: new Date().toISOString(), resolved_by: "automatic" } });
      return json(200, { cancelled: true, message: "Your order " + num + " has been cancelled." });
    }
  } else {
    if (o.status !== "delivered") return json(400, { error: "A return can be requested after your order has been delivered." });
    if (reason.length < 5) return json(400, { error: "Please tell us briefly why you want to return it." });
    const d = await sb("/rest/v1/order_events?select=created_at&order_number=eq." + enc(num) + "&status=eq.delivered&order=created_at.desc&limit=1");
    const when = d.ok && d.data && d.data[0] ? new Date(d.data[0].created_at) : null;
    if (when && Date.now() - when.getTime() > RETURN_DAYS * 86400000) return json(400, { error: "Returns can be requested within " + RETURN_DAYS + " days of delivery. Please message us and we will help." });
  }

  const ins = await sb("/rest/v1/order_requests", { method: "POST", body: { order_number: num, kind, reason: reason || null, requested_by: "customer" } });
  if (!ins.ok) return dbError(ins);
  await log(me.id, "customer", "order.request", "order", num, { kind });
  return json(201, { requested: true, message: kind === "cancel" ? "Your cancellation request was sent. We will confirm it shortly." : "Your return request was sent. We will contact you shortly." });
};
