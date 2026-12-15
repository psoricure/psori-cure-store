// Meta (WhatsApp Cloud API) calls this address when a customer writes to the business number.
// Set it in Meta: Callback URL = https://<your site>/api/whatsapp-webhook, Verify token = the value of WA_VERIFY_TOKEN.
// Messages are only accepted when they carry a valid signature made with WA_APP_SECRET.
const crypto = require("crypto");
const { sb, enc, str } = require("./_lib");

const text = (code, body) => ({ statusCode: code, headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" }, body });
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

exports.handler = async (event) => {
  if (event.httpMethod === "GET") {
    const q = event.queryStringParameters || {}, vt = process.env.WA_VERIFY_TOKEN;
    if (vt && q["hub.mode"] === "subscribe" && same(q["hub.verify_token"] || "", vt)) return text(200, String(q["hub.challenge"] || ""));
    return text(403, "Forbidden");
  }
  if (event.httpMethod !== "POST") return text(405, "Method not allowed");

  const secret = process.env.WA_APP_SECRET, raw = typeof event.body === "string" ? event.body : "";
  if (!secret) return text(503, "Not configured");
  const sig = String((event.headers || {})["x-hub-signature-256"] || "");
  const want = "sha256=" + crypto.createHmac("sha256", secret).update(raw).digest("hex");
  if (!sig || !same(sig, want)) return text(401, "Bad signature");

  let data; try { data = JSON.parse(raw); } catch (e) { return text(400, "Bad request"); }
  try {
    for (const entry of data.entry || []) for (const ch of entry.changes || []) for (const m of (ch.value && ch.value.messages) || []) {
      const wamid = str(m.id, 120), from = String(m.from || "").replace(/\D/g, "").slice(0, 15);
      if (!wamid || !from) continue;
      const dup = await sb("/rest/v1/whatsapp_messages?select=id&wamid=eq." + enc(wamid));
      if (dup.ok && dup.data && dup.data.length) continue;
      const body = m.type === "text" && m.text ? str(m.text.body, 1000) : "[" + str(m.type || "message", 20) + "]";
      await sb("/rest/v1/whatsapp_messages", { method: "POST", body: { wa_id: from, direction: "in", body, wamid, status: "received" } });
    }
  } catch (e) { console.error("WhatsApp webhook error:", e.message); }
  return text(200, "ok"); // always answer 200 so Meta does not keep resending
};
