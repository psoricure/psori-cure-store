// Safepay hosted checkout (Pakistan-based gateway). Cards and wallets are entered on Safepay's page, never on our site.
// Needs SAFEPAY_API_KEY and SAFEPAY_SECRET (and SAFEPAY_ENV = sandbox or production) in Vercel > Settings > Environment Variables.
const crypto = require("crypto");

const configured = () => !!(process.env.SAFEPAY_API_KEY && process.env.SAFEPAY_SECRET);
const env = () => (process.env.SAFEPAY_ENV === "production" ? "production" : "sandbox");
const base = () => process.env.SAFEPAY_BASE || (env() === "production" ? "https://api.getsafepay.com" : "https://sandbox.api.getsafepay.com");
const siteUrl = (event) => {
  const h = (event && event.headers) || {};
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/+$/, "");
  return "https://" + String(h["x-forwarded-host"] || h.host || "psori-cure-store.vercel.app").split(",")[0].trim();
};

// Returns { token, url } or throws.
async function createSession({ orderNumber, amount, event }) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 10000);
  let res, d;
  try {
    res = await fetch(base() + "/order/v1/init", { method: "POST", signal: ctl.signal, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client: process.env.SAFEPAY_API_KEY, amount: Number(amount), currency: "PKR", environment: env() }) });
    d = await res.json();
  } finally { clearTimeout(t); }
  const token = d && d.data && d.data.token;
  if (!res.ok || !token) throw new Error("Safepay did not create a payment session (" + res.status + ")");
  const site = siteUrl(event);
  // hosted checkout page (same URL format as Safepay's official Node SDK)
  const q = new URLSearchParams({ beacon: token, cancel_url: site + "/api/payment-return?cancelled=1&order=" + encodeURIComponent(orderNumber), env: env(),
    order_id: orderNumber, redirect_url: site + "/api/payment-return", source: "custom", webhooks: "false" });
  return { token, url: base() + "/checkout/pay?" + q.toString() };
}

// Safepay signs the tracker with your shared secret (HMAC-SHA256, hex).
function validSignature(tracker, sig) {
  if (!tracker || !sig || !process.env.SAFEPAY_SECRET) return false;
  const want = crypto.createHmac("sha256", process.env.SAFEPAY_SECRET).update(String(tracker)).digest("hex");
  const a = Buffer.from(want), b = Buffer.from(String(sig).toLowerCase());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Asks Safepay itself whether this payment finished (server to server, with our secret key). True only if Safepay says so.
async function trackerEnded(tracker) {
  if (!tracker || !/^[A-Za-z0-9_-]{6,120}$/.test(tracker) || !process.env.SAFEPAY_SECRET) return false;
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetch(base() + "/reporter/api/v1/payments/" + encodeURIComponent(tracker), { signal: ctl.signal, headers: { "X-SFPY-MERCHANT-SECRET": process.env.SAFEPAY_SECRET } });
    if (!res.ok) return false;
    const d = await res.json(); const x = (d && d.data) || {};
    const state = (x.tracker && x.tracker.state) || x.state || "";
    return state === "TRACKER_ENDED";
  } catch (e) { return false; } finally { clearTimeout(t); }
}

module.exports = { configured, createSession, validSignature, trackerEnded, siteUrl };
