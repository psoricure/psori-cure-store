// Safepay sends the customer back here after paying or cancelling. The payment is accepted only if the signature is valid
// and the tracker matches the one we created for that order.
const { sb, readBody, str, enc, allowed, log } = require("./_lib");
const { validSignature, trackerEnded } = require("./_safepay");
const notify = require("./_notify");

const go = (to) => ({ statusCode: 303, headers: { Location: to, "Cache-Control": "no-store" }, body: "" });

exports.handler = async (event) => {
  const q = event.queryStringParameters || {};
  let b = {};
  if (event.httpMethod === "POST") { b = readBody(event) || {}; if (!Object.keys(b).length && event.body) { try { b = Object.fromEntries(new URLSearchParams(event.body)); } catch (e) {} } }
  const order = str(b.order_id || q.order || "", 20).replace(/[^A-Za-z0-9-]/g, "");
  if (q.cancelled) return go("/?payment=cancelled&order=" + enc(order) + "#track");
  if (!(await allowed(event, "payret", 30, 600))) return go("/?payment=failed#track");
  const tracker = str(b.tracker || q.tracker, 120), sig = str(b.sig || q.sig, 200);
  if (!order || !tracker) return go("/?payment=failed&order=" + enc(order) + "#track");
  // accepted if the signature is valid, or Safepay itself confirms the payment finished
  if (!validSignature(tracker, sig) && !(await trackerEnded(tracker))) return go("/?payment=failed&order=" + enc(order) + "#track");
  const r = await sb("/rest/v1/orders?order_number=eq." + enc(order) + "&payment_reference=eq." + enc(tracker) + "&payment_status=neq.paid",
    { method: "PATCH", prefer: "return=representation", body: { payment_status: "paid", paid_at: new Date().toISOString() } });
  const hit = r.ok && Array.isArray(r.data) && r.data.length > 0;
  if (hit) { await log(null, "system", "payment.paid", "order", order, { provider: "safepay" }); await notify.send("payment_received", order, event); }
  // already paid earlier (customer refreshed the page) also counts as success
  let paid = hit;
  if (!paid && r.ok) { const c = await sb("/rest/v1/orders?select=payment_status&order_number=eq." + enc(order) + "&payment_reference=eq." + enc(tracker)); paid = c.ok && c.data && c.data[0] && c.data[0].payment_status === "paid"; }
  return go("/?payment=" + (paid ? "success" : "failed") + "&order=" + enc(order) + "#track");
};
