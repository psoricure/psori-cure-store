// Meta (WhatsApp Cloud API) calls this address when a customer writes to the business number.
// Set it in Meta: Callback URL = https://<your site>/api/whatsapp-webhook, Verify token = the value of WA_VERIFY_TOKEN.
// Messages are only accepted when they carry a valid signature made with WA_APP_SECRET.
const crypto = require("crypto");
const { sb, enc, str } = require("./_lib");
const wa = require("./_whatsapp");
const ai = require("./_ai");

const text = (code, body) => ({ statusCode: code, headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" }, body });
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

// AI answers on WhatsApp. Only when: the owner switched it on, the WhatsApp API passed a real test, the Gemini key is set, and no team member has
// replied to this customer in the last 12 hours. The AI knows only the public store facts here (no order data), and every message is labelled "AI assistant".
async function aiReply(from, body) {
  try {
    const cfg = await wa.getConfig();
    if (!cfg.ai_reply || wa.apiState(cfg) !== "working" || !ai.configured()) return;
    const since = new Date(Date.now() - 12 * 3600 * 1000).toISOString();
    const hist = await sb("/rest/v1/whatsapp_messages?select=direction,body,staff,created_at&wa_id=eq." + enc(from) + "&order=created_at.desc&limit=12");
    const rows = hist.ok && Array.isArray(hist.data) ? hist.data : [];
    if (rows.some((x) => x.direction === "out" && x.staff && x.staff !== "AI assistant" && String(x.created_at) > since)) return; // a person is handling this customer
    if (rows.filter((x) => x.direction === "out" && x.staff === "AI assistant" && String(x.created_at) > new Date(Date.now() - 3600 * 1000).toISOString()).length >= 8) return; // at most 8 AI answers an hour per customer
    let reply;
    if (ai.EMERGENCY.test(body)) reply = ai.EMERGENCY_REPLY;
    else if (ai.HUMAN.test(body)) reply = "Of course. A member of our team will reply to you here as soon as possible.";
    else {
      const sys = await ai.systemPrompt(null); if (!sys) return;
      const turns = rows.slice().reverse().map((x) => ({ role: x.direction === "in" ? "user" : "model", text: x.body }));
      if (!turns.length || turns[turns.length - 1].role !== "user") turns.push({ role: "user", text: body });
      const g = await ai.generate(sys.text + "\nThis is WhatsApp: keep answers short and plain text.", turns);
      if (g.error) return;
      reply = ai.BAD_CLAIM.test(g.text) ? ai.SAFE_FALLBACK : g.text;
    }
    const r = await wa.sendText(from, reply);
    await sb("/rest/v1/whatsapp_messages", { method: "POST", body: { wa_id: from, direction: "out", body: reply, wamid: r.id || null, status: r.ok ? "sent" : "failed", staff: "AI assistant" } });
  } catch (e) { console.error("WhatsApp AI error:", e.message); }
}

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
      if (m.type === "text") await aiReply(from, body);
    }
  } catch (e) { console.error("WhatsApp webhook error:", e.message); }
  return text(200, "ok"); // always answer 200 so Meta does not keep resending
};
