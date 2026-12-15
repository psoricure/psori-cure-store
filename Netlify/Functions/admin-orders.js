// Staff only (orders desk). Header: Authorization: Bearer <staff login token>
// GET  /api/admin-orders?q=&status=&payment=      -> list with search and filters, plus counts
// GET  /api/admin-orders?number=PC-1001           -> one order with items, timeline, requests and email log
// POST /api/admin-orders { action, order_number, ... }
//   status | payment | shipment | request.resolve | refund
// Roles: support can view and move orders along; only owner and manager can cancel, refund or change payments.
const { json, sb, enc, readBody, str, getStaff, log } = require("./_lib");
const { ALL_STATUS, PAY, ORDER_NO, LABEL, addEvent, setStatus } = require("./_orders");
const notify = require("./_notify");

const MANAGERS = ["owner", "manager"];
const bad = (m) => json(400, { error: m });
const money = (v, max) => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n * 100) / 100 : null; };
const digits = (s) => String(s || "").replace(/\D/g, "");
const rows = (r) => (r && r.ok && Array.isArray(r.data) ? r.data : []);

const LIST = "order_number,status,payment_status,payment_method,total,created_at,ship_name,ship_phone,ship_city,items:order_items(product_name,quantity),shipments(courier,tracking_number)";
const FULL = "order_number,id,status,payment_status,payment_method,subtotal,shipping_fee,discount_total,total,currency,created_at,notes,customer_id,ship_name,ship_phone,ship_line1,ship_city,ship_province,ship_postal,items:order_items(product_id,product_name,quantity,unit_price,line_total)";

async function list(q, role) {
  const r = await sb("/rest/v1/orders?select=" + LIST + "&order=created_at.desc&limit=500");
  if (!r.ok) return json(500, { error: "Could not load orders." });
  const all = r.data || [], counts = {};
  for (const o of all) counts[o.status] = (counts[o.status] || 0) + 1;
  const term = str(q.q, 60).toLowerCase(), td = digits(term);
  let out = all.filter((o) => {
    if (q.status && o.status !== q.status && !(q.status === "processing" && o.status === "packed")) return false;
    if (q.payment && o.payment_status !== q.payment) return false;
    if (!term) return true;
    return String(o.order_number).toLowerCase().includes(term) || String(o.ship_name || "").toLowerCase().includes(term)
      || String(o.ship_city || "").toLowerCase().includes(term) || (td.length >= 3 && digits(o.ship_phone).includes(td))
      || (o.shipments || []).some((s) => String(s.tracking_number || "").toLowerCase().includes(term));
  });
  const total = out.length;
  out = out.slice(0, 200);
  const pend = await sb("/rest/v1/order_requests?select=order_number&status=eq.pending");
  return json(200, { orders: out, total, counts, pending_requests: rows(pend).length, request_orders: rows(pend).map((x) => x.order_number), role });
}

async function detail(num, role) {
  if (!ORDER_NO.test(num)) return bad("Invalid order number.");
  let r = await sb("/rest/v1/orders?select=" + FULL + ",shipments(id,courier,tracking_number,tracking_url,status)&order_number=eq." + enc(num));
  if (!r.ok) r = await sb("/rest/v1/orders?select=" + FULL + ",shipments(id,courier,tracking_number,status)&order_number=eq." + enc(num));
  if (!r.ok) return json(500, { error: "Could not load this order." });
  if (!r.data || !r.data[0]) return json(404, { error: "Order not found." });
  const [ev, rq, nt] = await Promise.all([
    sb("/rest/v1/order_events?select=status,note,source,actor,created_at&order_number=eq." + enc(num) + "&order=created_at.asc"),
    sb("/rest/v1/order_requests?select=id,kind,reason,status,refund_amount,admin_note,requested_by,created_at,resolved_at&order_number=eq." + enc(num) + "&order=created_at.desc"),
    sb("/rest/v1/order_notifications?select=kind,recipient,status,detail,created_at&order_number=eq." + enc(num) + "&order=created_at.desc&limit=20")
  ]);
  const o = r.data[0];
  let email = "";
  if (o.customer_id) { const c = await sb("/rest/v1/customers?select=email&id=eq." + enc(o.customer_id)); email = c.ok && c.data && c.data[0] ? c.data[0].email || "" : ""; }
  return json(200, { order: { ...o, email }, events: rows(ev), requests: rows(rq), notifications: rows(nt), mail_configured: notify.configured(), role });
}

async function loadSimple(num) {
  const r = await sb("/rest/v1/orders?select=id,status,payment_status,total&order_number=eq." + enc(num));
  return r.ok && r.data && r.data[0] ? r.data[0] : null;
}
async function setPayment(num, order, ps, actor) {
  const patch = { payment_status: ps };
  if (ps === "paid") patch.paid_at = new Date().toISOString();
  let r = await sb("/rest/v1/orders?order_number=eq." + enc(num), { method: "PATCH", body: patch });
  if (!r.ok && patch.paid_at) { delete patch.paid_at; r = await sb("/rest/v1/orders?order_number=eq." + enc(num), { method: "PATCH", body: patch }); }
  if (!r.ok) return false;
  await sb("/rest/v1/payments?order_id=eq." + enc(order.id), { method: "PATCH", body: { status: ps } });
  await log(actor.user.id, actor.role, "order.payment", "order", num, { payment_status: ps });
  return true;
}
const who = (a) => (a.user.email || "staff").slice(0, 80);

exports.handler = async (event) => {
  const st = await getStaff(event);
  if (st.error) return st.error;
  const q = event.queryStringParameters || {};

  if (event.httpMethod === "GET") return q.number ? detail(str(q.number, 20), st.role) : list(q, st.role);
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });

  const b = readBody(event) || {};
  const action = str(b.action, 20), num = str(b.order_number, 20), isMgr = MANAGERS.includes(st.role);
  if (action !== "request.resolve" && !ORDER_NO.test(num)) return bad("Invalid order number.");
  const note = str(b.note, 300);

  // ---- change the order status ----
  if (action === "status") {
    if (!ALL_STATUS.includes(b.status)) return bad("Invalid status.");
    if (["cancelled", "returned"].includes(b.status) && !isMgr) return json(403, { error: "Only owners and managers can cancel or return an order." });
    const o = await loadSimple(num); if (!o) return json(404, { error: "Order not found." });
    if (o.status === b.status) return bad("This order is already " + LABEL[b.status] + ".");
    const r = await setStatus(num, b.status, { actorId: st.user.id, role: st.role, actorLabel: who(st), note, event, notify: b.notify !== false });
    if (!r.ok) return r.notFound ? json(404, { error: r.error }) : json(500, { error: r.error });
    return json(200, { order_number: num, status: b.status, label: LABEL[b.status], mail: r.mail });
  }

  // ---- payment status ----
  if (action === "payment") {
    if (!isMgr) return json(403, { error: "Only owners and managers can change payment status." });
    if (!PAY.includes(b.payment_status)) return bad("Invalid payment status.");
    const o = await loadSimple(num); if (!o) return json(404, { error: "Order not found." });
    if (!(await setPayment(num, o, b.payment_status, st))) return json(500, { error: "Something went wrong. Please try again." });
    let mail = null;
    if (b.payment_status === "paid" && o.payment_status !== "paid" && b.notify !== false) mail = await notify.send("payment_received", num, event);
    return json(200, { order_number: num, payment_status: b.payment_status, mail });
  }

  // ---- courier and tracking number (entered by hand; we never present this as live tracking) ----
  if (action === "shipment") {
    const courier = str(b.courier, 60), tn = str(b.tracking_number, 60), url = str(b.tracking_url, 300);
    if (!courier) return bad("Please choose or type the courier name.");
    if (tn && !/^[A-Za-z0-9][A-Za-z0-9 _\-\/]{2,59}$/.test(tn)) return bad("The tracking number can use letters, numbers, spaces and dashes only.");
    if (url && !/^https:\/\/[^\s<>"']+$/i.test(url)) return bad("The tracking link must start with https://");
    const o = await loadSimple(num); if (!o) return json(404, { error: "Order not found." });
    const ex = await sb("/rest/v1/shipments?select=id&order_id=eq." + enc(o.id));
    const body = { courier, tracking_number: tn || null, tracking_url: url || null };
    let r;
    if (rows(ex)[0]) {
      r = await sb("/rest/v1/shipments?order_id=eq." + enc(o.id), { method: "PATCH", body: { ...body, updated_at: new Date().toISOString() } });
      if (!r.ok) r = await sb("/rest/v1/shipments?order_id=eq." + enc(o.id), { method: "PATCH", body: { courier, tracking_number: tn || null } });
    } else {
      r = await sb("/rest/v1/shipments", { method: "POST", body: { order_id: o.id, ...body } });
      if (!r.ok) r = await sb("/rest/v1/shipments", { method: "POST", body: { order_id: o.id, courier, tracking_number: tn || null } });
      if (!r.ok) r = await sb("/rest/v1/shipments", { method: "POST", body: { order_id: o.id, courier, tracking_number: tn || null, status: "shipped" } });
    }
    if (!r.ok) return json(500, { error: "Could not save the tracking details. Please try again." });
    await addEvent(num, o.status, "Courier details added by our team: " + courier + (tn ? " · " + tn : ""), "team", who(st));
    await log(st.user.id, st.role, "order.shipment", "order", num, { courier, tracking_number: tn || null });
    let mail = null, status = o.status;
    if (b.mark_shipped && ["pending", "confirmed", "processing", "packed"].includes(o.status)) {
      const s = await setStatus(num, "shipped", { actorId: st.user.id, role: st.role, actorLabel: who(st), note: "Handed to " + courier, event });
      if (s.ok) { status = "shipped"; mail = s.mail; }
    }
    return json(200, { order_number: num, courier, tracking_number: tn || null, status, mail });
  }

  // ---- decide a customer's cancellation or return request ----
  if (action === "request.resolve") {
    if (!isMgr) return json(403, { error: "Only owners and managers can decide cancellations and returns." });
    const id = Number(b.id), decision = str(b.decision, 10), adminNote = str(b.admin_note, 300);
    if (!Number.isInteger(id) || id < 1) return bad("Invalid request.");
    if (!["approve", "reject"].includes(decision)) return bad("Please choose approve or reject.");
    const rr = await sb("/rest/v1/order_requests?select=id,order_number,kind,status&id=eq." + id);
    const rq = rr.ok && rr.data && rr.data[0];
    if (!rq) return json(404, { error: "Request not found." });
    if (rq.status !== "pending") return bad("This request was already decided.");
    const o = await loadSimple(rq.order_number); if (!o) return json(404, { error: "Order not found." });
    const now = new Date().toISOString();
    if (decision === "reject") {
      await sb("/rest/v1/order_requests?id=eq." + id, { method: "PATCH", body: { status: "rejected", admin_note: adminNote || null, resolved_at: now, resolved_by: who(st) } });
      await log(st.user.id, st.role, "order.request_rejected", "order", rq.order_number, { kind: rq.kind });
      return json(200, { id, status: "rejected" });
    }
    let refund = b.refund_amount === undefined || b.refund_amount === "" || b.refund_amount === null ? null : money(b.refund_amount, 10000000);
    if (b.refund_amount !== undefined && b.refund_amount !== "" && b.refund_amount !== null && refund === null) return bad("Please enter a valid refund amount.");
    if (refund !== null && refund > Number(o.total)) return bad("The refund cannot be more than the order total.");
    if (rq.kind === "cancel" && !["pending", "confirmed", "processing", "packed"].includes(o.status)) return bad("This order has already been shipped, so it cannot be cancelled. Reject the request or handle it as a return after delivery.");
    if (rq.kind === "return" && o.status !== "delivered") return bad("Only a delivered order can be returned.");
    if (o.payment_status === "paid" && refund === null) refund = Number(o.total);
    if (o.payment_status !== "paid") refund = null; // nothing was paid, so there is nothing to refund
    if (refund !== null) await setPayment(rq.order_number, o, "refunded", st);
    const s = await setStatus(rq.order_number, rq.kind === "cancel" ? "cancelled" : "returned", { actorId: st.user.id, role: st.role, actorLabel: who(st), note: rq.kind === "cancel" ? "Cancellation approved" : "Return approved", event, extra: { refund_amount: refund } });
    if (!s.ok) return json(500, { error: s.error });
    await sb("/rest/v1/order_requests?id=eq." + id, { method: "PATCH", body: { status: refund !== null ? "refunded" : "approved", refund_amount: refund, admin_note: adminNote || null, resolved_at: now, resolved_by: who(st) } });
    return json(200, { id, status: refund !== null ? "refunded" : "approved", refund_amount: refund, mail: s.mail });
  }

  // ---- staff records a return and refund themselves (no customer request needed) ----
  if (action === "refund") {
    if (!isMgr) return json(403, { error: "Only owners and managers can record refunds." });
    const o = await loadSimple(num); if (!o) return json(404, { error: "Order not found." });
    if (!["delivered", "shipped", "in_transit", "out_for_delivery"].includes(o.status)) return bad("Returns can be recorded once an order has been shipped.");
    const refund = b.refund_amount === undefined || b.refund_amount === "" ? 0 : money(b.refund_amount, 10000000);
    if (refund === null || refund > Number(o.total)) return bad("Please enter a valid refund amount (not more than the order total).");
    const paid = o.payment_status === "paid";
    if (refund > 0 && !paid) return bad("This order was not paid yet, so there is no money to refund. Use refund amount 0.");
    if (paid && refund > 0) await setPayment(num, o, "refunded", st);
    await sb("/rest/v1/order_requests", { method: "POST", body: { order_number: num, kind: "return", reason: note || "Recorded by our team", status: refund > 0 ? "refunded" : "approved", refund_amount: refund > 0 ? refund : null, requested_by: "staff", resolved_at: new Date().toISOString(), resolved_by: who(st) } });
    const s = await setStatus(num, "returned", { actorId: st.user.id, role: st.role, actorLabel: who(st), note: note || "Return recorded", event, extra: { refund_amount: refund > 0 ? refund : null } });
    if (!s.ok) return json(500, { error: s.error });
    return json(200, { order_number: num, status: "returned", refund_amount: refund, mail: s.mail });
  }

  return bad("Unknown action.");
};
