// Public one-click opt-out from marketing email. GET shows a confirmation page; POST (mail apps' one-click) does the same.
const { json, sb, enc, UUID } = require("./_lib");
const B = require("./_biz");
const page = (msg) => ({ statusCode: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }, body: `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PSORI CURE</title><body style="margin:0;background:#050807;color:#f4f1e8;font-family:Arial,sans-serif;display:grid;place-items:center;min-height:100vh;text-align:center;padding:20px"><div style="max-width:420px"><div style="font:600 26px Georgia,serif;letter-spacing:3px;color:#d4b349;margin-bottom:18px">PSORI CURE</div><p style="line-height:1.6">${msg}</p><p><a style="color:#d4b349" href="/">Back to the shop</a></p></div></body>` });
exports.handler = async (event) => {
  const q = event.queryStringParameters || {}, id = String(q.c || ""), t = String(q.t || "");
  if (!UUID.test(id) || !B.unsubOk(id, t)) return page("This link is not valid. You can also switch marketing off in your account, under Preferences.");
  if (id !== "00000000-0000-4000-8000-000000000000") await sb("/rest/v1/customer_preferences?customer_id=eq." + enc(id), { method: "PATCH", body: { marketing_consent: false, notify_promotions: false } });
  return event.httpMethod === "POST" ? json(200, { ok: true }) : page("You are unsubscribed. We will not send you marketing messages. Order updates about your own orders will still reach you.");
};
