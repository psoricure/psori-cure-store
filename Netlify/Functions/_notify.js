// Order emails. Sent through Brevo (free plan). If it is not set up, orders still work and each email is recorded as "skipped".
// Vercel settings: BREVO_API_KEY (secret), MAIL_FROM (the sender address you verified in Brevo), MAIL_FROM_NAME (optional).
const { sb, enc } = require("./_lib");

const configured = () => !!(process.env.BREVO_API_KEY && process.env.MAIL_FROM);
const endpoint = () => (process.env.BREVO_URL || "https://api.brevo.com") + "/v3/smtp/email";
const siteUrl = (event) => {
  const h = (event && event.headers) || {};
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/+$/, "");
  return "https://" + String(h["x-forwarded-host"] || h.host || "psori-cure-store.vercel.app").split(",")[0].trim();
};
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (n) => "PKR " + Math.round(Number(n) || 0).toLocaleString("en-US");
const KIND_BY_STATUS = { shipped: "shipped", out_for_delivery: "out_for_delivery", delivered: "delivered", cancelled: "cancelled", returned: "refund" };

async function loadOrder(num) {
  const core = "order_number,status,payment_status,payment_method,subtotal,shipping_fee,discount_total,total,customer_id,ship_name,ship_phone,ship_line1,ship_city,ship_province,ship_postal,items:order_items(product_name,quantity,line_total),shipments(courier,tracking_number)";
  let r = await sb("/rest/v1/orders?select=" + core + ",notify_email,est_delivery,payment_provider&order_number=eq." + enc(num));
  if (!r.ok) r = await sb("/rest/v1/orders?select=" + core + "&order_number=eq." + enc(num));
  return r.ok && r.data && r.data[0] ? r.data[0] : null;
}

// Who gets the email, and are they happy to receive it?
async function recipient(o) {
  let email = o.notify_email || "", skip = null;
  if (o.customer_id) {
    const c = await sb("/rest/v1/customers?select=email&id=eq." + enc(o.customer_id));
    if (!email && c.ok && c.data && c.data[0]) email = c.data[0].email || "";
    const p = await sb("/rest/v1/customer_preferences?select=notify_email,notify_order_updates&customer_id=eq." + enc(o.customer_id));
    const pr = p.ok && p.data && p.data[0];
    if (pr && (pr.notify_email === false || pr.notify_order_updates === false)) skip = "Customer turned off order emails";
  }
  return { email: String(email || "").trim(), skip };
}

// ---- email design (black and gold, simple HTML that works in every mail app) ----
function layout(title, intro, inner, site) {
  return `<!doctype html><html><body style="margin:0;background:#f4f1e8;font-family:Arial,Helvetica,sans-serif;color:#222">
<div style="max-width:560px;margin:0 auto;padding:24px 14px"><div style="background:#050807;padding:22px;text-align:center;border-radius:6px 6px 0 0">
<div style="font:600 24px Georgia,serif;letter-spacing:3px;color:#d4b349">PSORI CURE</div><div style="color:#a29f8e;font-size:12px;margin-top:4px">Care for psoriasis-prone skin</div></div>
<div style="background:#fff;padding:24px;border:1px solid #e4dfcf;border-top:3px solid #d4b349;border-radius:0 0 6px 6px">
<h2 style="margin:0 0 10px;font:600 21px Georgia,serif;color:#111">${esc(title)}</h2><p style="margin:0 0 16px;line-height:1.55">${intro}</p>${inner}
<p style="margin:22px 0 0"><a href="${esc(site)}/#track" style="background:#050807;color:#d4b349;padding:11px 20px;text-decoration:none;border-radius:3px;display:inline-block">Track your order</a></p>
<p style="margin:22px 0 0;font-size:12px;color:#777;line-height:1.5">Questions? Reply to this email or message us on WhatsApp. PSORI CURE products are skincare, not a medical treatment.</p></div></div></body></html>`;
}
const itemsTable = (o) => `<table style="width:100%;border-collapse:collapse;font-size:14px;margin:6px 0 4px">${(o.items || []).map((i) =>
  `<tr><td style="padding:6px 0;border-bottom:1px solid #eee">${esc(i.product_name)} × ${Number(i.quantity)}</td><td style="padding:6px 0;border-bottom:1px solid #eee;text-align:right">${money(i.line_total)}</td></tr>`).join("")}
<tr><td style="padding:8px 0;font-weight:bold">Total</td><td style="padding:8px 0;text-align:right;font-weight:bold">${money(o.total)}</td></tr></table>`;
const addr = (o) => [o.ship_line1, o.ship_city, o.ship_province, o.ship_postal].filter(Boolean).map(esc).join(", ");

function compose(kind, o, extra, site) {
  const n = esc(o.order_number), name = esc((o.ship_name || "").split(" ")[0] || "there"), sh = (o.shipments || [])[0] || {};
  const pay = o.payment_status === "paid" ? "Paid" : (o.payment_method === "online" || o.payment_provider) ? "Online payment, awaiting confirmation" : "Cash on delivery";
  switch (kind) {
    case "order_placed": return { subject: `Order ${o.order_number} received | PSORI CURE`, html: layout("Thank you for your order", `Hello ${name}, we have received your order <strong>${n}</strong>. We will confirm it shortly.`,
      itemsTable(o) + `<p style="font-size:14px;line-height:1.6;margin:10px 0 0"><strong>Payment:</strong> ${esc(pay)}<br><strong>Delivery to:</strong> ${addr(o) || "As given at checkout"}${o.est_delivery ? `<br><strong>Estimated delivery:</strong> ${esc(o.est_delivery)}` : ""}</p>`, site) };
    case "payment_received": return { subject: `Payment received for order ${o.order_number} | PSORI CURE`, html: layout("Payment received", `Hello ${name}, we have received your payment for order <strong>${n}</strong>. Thank you.`,
      `<p style="font-size:14px;margin:0">Amount paid: <strong>${money(o.total)}</strong></p>`, site) };
    case "shipped": return { subject: `Your order ${o.order_number} has shipped | PSORI CURE`, html: layout("Your order is on its way", `Hello ${name}, order <strong>${n}</strong> has been handed to the courier.`,
      `<p style="font-size:14px;line-height:1.6;margin:0"><strong>Courier:</strong> ${esc(sh.courier || "To be confirmed")}<br><strong>Tracking number:</strong> ${esc(sh.tracking_number || "To be added")}</p>
       <p style="font-size:12px;color:#777;margin:8px 0 0">Tracking details are updated by our team and shown on our website.</p>`, site) };
    case "out_for_delivery": return { subject: `Order ${o.order_number} is out for delivery | PSORI CURE`, html: layout("Out for delivery", `Hello ${name}, order <strong>${n}</strong> is out for delivery today. Please keep your phone nearby${o.payment_status === "paid" ? "." : ` and keep <strong>${money(o.total)}</strong> ready for cash on delivery.`}`, "", site) };
    case "delivered": return { subject: `Order ${o.order_number} delivered | PSORI CURE`, html: layout("Your order was delivered", `Hello ${name}, order <strong>${n}</strong> has been delivered. We hope you like it. You can now write a review from your account.`, itemsTable(o), site) };
    case "cancelled": return { subject: `Order ${o.order_number} cancelled | PSORI CURE`, html: layout("Your order was cancelled", `Hello ${name}, order <strong>${n}</strong> has been cancelled.${extra && extra.note ? " " + esc(extra.note) : ""}${o.payment_status === "paid" || o.payment_status === "refunded" ? " If you paid online, we will contact you about your refund." : ""}`, "", site) };
    case "refund": return { subject: `Return and refund update for order ${o.order_number} | PSORI CURE`, html: layout("Return and refund update", `Hello ${name}, your return for order <strong>${n}</strong> has been processed.`,
      extra && extra.refund_amount ? `<p style="font-size:14px;margin:0">Refund amount: <strong>${money(extra.refund_amount)}</strong>. We will contact you about how the refund reaches you.</p>` : "", site) };
  }
  return null;
}

async function deliver(to, name, mail) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 7000);
  try {
    const res = await fetch(endpoint(), { method: "POST", signal: ctl.signal,
      headers: { "api-key": process.env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sender: { name: process.env.MAIL_FROM_NAME || "PSORI CURE", email: process.env.MAIL_FROM }, to: [{ email: to, name: name || undefined }], subject: mail.subject, htmlContent: mail.html }) });
    if (res.ok) return { status: "sent", detail: null };
    let m = ""; try { m = (await res.json()).message || ""; } catch (e) {}
    return { status: "failed", detail: ("HTTP " + res.status + " " + m).slice(0, 200) };
  } catch (e) { return { status: "failed", detail: String(e.name === "AbortError" ? "timed out" : e.message).slice(0, 200) }; }
  finally { clearTimeout(timer); }
}

const WA_KIND = { order_placed: "order_placed", shipped: "shipped", delivered: "delivered" };

// Sends one email and records the result. Never throws: a mail problem must not break an order.
async function send(kind, orderNumber, event, extra) {
  let result = { status: "skipped", detail: "Unknown order" }, to = "";
  try {
    const o = await loadOrder(orderNumber);
    if (o) {
      const rc = await recipient(o); to = rc.email;
      if (rc.skip) result = { status: "skipped", detail: rc.skip };
      else if (!to) result = { status: "skipped", detail: "No email address on this order" };
      else if (!configured()) result = { status: "skipped", detail: "Email is not set up yet" };
      else { const mail = compose(kind, o, extra || {}, siteUrl(event)); result = mail ? await deliver(to, o.ship_name, mail) : { status: "skipped", detail: "No template" }; }
    }
    await sb("/rest/v1/order_notifications", { method: "POST", body: { order_number: orderNumber, channel: "email", kind, recipient: to || null, status: result.status, detail: result.detail } });
  } catch (e) { console.error("Notification error:", e.message); result = { status: "failed", detail: "Unexpected error" }; }
  // WhatsApp (only does anything when the API is connected, tested and switched on; otherwise it just logs "skipped")
  try { const wk = WA_KIND[kind]; if (wk) await require("./_whatsapp").notifyOrder(wk, orderNumber); } catch (e) { console.error("WhatsApp hook error:", e.message); }
  return { kind, ...result };
}

async function notifyStatus(orderNumber, status, event, extra) {
  const kind = KIND_BY_STATUS[status];
  return kind ? send(kind, orderNumber, event, extra) : null;
}

module.exports = { configured, send, notifyStatus, KIND_BY_STATUS, compose, siteUrl };
