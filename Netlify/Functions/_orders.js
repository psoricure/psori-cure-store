// Order statuses, timeline and status changes shared by the customer and admin functions.
const { sb, enc, log, str } = require("./_lib");

// The delivery journey, in order. "packed" is the old name for "processing" and is still understood.
const STAGES = ["pending", "confirmed", "processing", "shipped", "in_transit", "out_for_delivery", "delivered"];
const ALL_STATUS = [...STAGES, "packed", "cancelled", "returned"];
const LABEL = {
  pending: "Order Placed", confirmed: "Order Confirmed", processing: "Processing", packed: "Processing", shipped: "Shipped",
  in_transit: "In Transit", out_for_delivery: "Out for Delivery", delivered: "Delivered", cancelled: "Cancelled", returned: "Returned or Refunded"
};
const PAY = ["pending", "paid", "failed", "refunded"];
const CANCELLABLE = ["pending", "confirmed", "processing", "packed"];
const RETURN_DAYS = 7;
const ORDER_NO = /^PC-[0-9]{4,10}$/;

// Writes one line on the order timeline. Never stops the order if the timeline table is not there yet.
async function addEvent(orderNumber, status, note, source, actor) {
  try {
    const r = await sb("/rest/v1/order_events", { method: "POST", body: { order_number: orderNumber, status, note: note ? str(note, 300) : null, source: source || "team", actor: actor || null } });
    return r.ok;
  } catch (e) { return false; }
}

// Changes the status, adds it to the timeline, logs it and (optionally) emails the customer.
async function setStatus(orderNumber, status, o = {}) {
  const r = await sb("/rest/v1/orders?order_number=eq." + enc(orderNumber), { method: "PATCH", prefer: "return=representation", body: { status } });
  if (!r.ok) return { ok: false, error: "Something went wrong. Please try again." };
  if (!r.data || !r.data[0]) return { ok: false, notFound: true, error: "Order not found." };
  await addEvent(orderNumber, status, o.note, o.source || "team", o.actorLabel);
  await log(o.actorId, o.role, "order.status", "order", orderNumber, { status, note: o.note || null });
  let mail = null;
  if (o.notify !== false) { const { notifyStatus } = require("./_notify"); mail = await notifyStatus(orderNumber, status, o.event, o.extra); }
  if (status === "delivered") { try { await require("./_biz").onDelivered(orderNumber); } catch (e) {} }
  return { ok: true, order: r.data[0], mail };
}

module.exports = { STAGES, ALL_STATUS, LABEL, PAY, CANCELLABLE, RETURN_DAYS, ORDER_NO, addEvent, setStatus };
