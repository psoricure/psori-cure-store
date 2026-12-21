// Website AI chat. GET -> { ai: true|false }.  POST { action }:
//   ask      { message, history[], chat_id?, chat_token?, keep_history? }  AI answer (or the team's chat if a human has taken over)
//   handover { share:true, name, phone|email, note?, history[], chat_id?, chat_token? }  asks for a human; shares the chat with our team
//   poll     { chat_id, chat_token, after }   new messages (human replies)
//   mine     (logged in)   saved chats       forget { chat_id?, chat_token? } (deletes saved chats)
// Nothing is saved unless the customer ticks "save this chat" or asks for a human. Secrets never leave the server.
const crypto = require("crypto");
const { json, sb, enc, readBody, str, UUID, allowed, tooMany, getUser, getCustomer, dbError } = require("./_lib");
const ai = require("./_ai");

const EMAIL = /^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$/;
const hash = (t) => crypto.createHash("sha256").update(String(t)).digest("hex");
const rows = (r) => (r && r.ok && Array.isArray(r.data) ? r.data : []);
const DAILY = () => Math.max(20, Number(process.env.AI_DAILY_LIMIT) || 400);
const cleanTurns = (h) => (Array.isArray(h) ? h : []).slice(-10).map((t) => ({ role: t && t.role === "model" ? "model" : "user", text: ai.cut(t && t.text, 800) })).filter((t) => t.text);

async function loadChat(b) {
  if (!UUID.test(String(b.chat_id || "")) || !b.chat_token) return null;
  const r = await sb("/rest/v1/ai_chats?select=*&id=eq." + b.chat_id);
  const c = rows(r)[0];
  if (!c) return null;
  const a = Buffer.from(c.token_hash), t = Buffer.from(hash(b.chat_token));
  return a.length === t.length && crypto.timingSafeEqual(a, t) ? c : null;
}
async function newChat(me, extra) {
  const token = crypto.randomBytes(24).toString("hex");
  const r = await sb("/rest/v1/ai_chats", { method: "POST", prefer: "return=representation", body: { customer_id: me ? me.id : null, token_hash: hash(token), keep_history: true, ...extra } });
  return r.ok && r.data && r.data[0] ? { chat: r.data[0], token } : null;
}
const addMsg = (chat, sender, body, staff) => sb("/rest/v1/ai_chat_messages", { method: "POST", body: { chat_id: chat, sender, body: String(body).slice(0, 2000), staff: staff || null } });
const touch = (id, status) => sb("/rest/v1/ai_chats?id=eq." + id, { method: "PATCH", body: { updated_at: new Date().toISOString(), ...(status ? { status } : {}) } });

exports.handler = async (event) => {
  const aic = await require("./_biz").getCfg("ai_config"), aiOn = ai.configured() && aic.chat_enabled !== false;
  if (event.httpMethod === "GET") return json(200, { ai: aiOn });
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  const b = readBody(event) || {};
  const action = str(b.action, 12);

  if (action === "ask") {
    const message = str(b.message, 500), voice = ["ur", "hi", "en"].includes(b.voice) ? b.voice : "", t0 = Date.now();
    if (!message) return json(400, { error: "Please type your question." });
    if (!(await allowed(event, "aichat", 25, 600))) return tooMany();
    let chat = await loadChat(b);
    if (chat && (chat.status === "waiting_human" || chat.status === "human")) { // a person is handling this chat: no AI answer
      await addMsg(chat.id, "customer", message); await touch(chat.id);
      return json(200, { reply: null, status: chat.status, chat_id: chat.id });
    }
    const out = {};
    const save = async (reply) => { if (chat) { await addMsg(chat.id, "customer", message); if (reply) await addMsg(chat.id, "ai", reply); await touch(chat.id); } };
    if (ai.EMERGENCY.test(message)) { const er = ai.say("emergency", message); await save(er); return json(200, { reply: er, sender: "ai", emergency: true, chat_id: chat && chat.id }); }
    if (ai.HUMAN.test(message)) return json(200, { reply: ai.say("human", message), sender: "ai", offer_handover: true, chat_id: chat && chat.id });
    if (!aiOn) return json(200, { fallback: true, reason: "not_configured" });
    if (ai.GREETING.test(message)) { const gr = ai.say("hello", message, voice); await save(gr); return json(200, { reply: gr, sender: "ai", chat_id: chat && chat.id }); }
    if (!(await allowed({ headers: { "x-nf-client-connection-ip": "all-visitors" } }, "aiday", Math.max(20, Number(aic.daily_limit) || DAILY()), 86400)))
      return json(200, { fallback: true, reason: "limit", reply: ai.say("limit", message), offer_handover: true });

    const user = await getUser(event), me = user ? await getCustomer(user) : null;
    if (!chat && b.keep_history === true) { const n = await newChat(me, {}); if (n) { chat = n.chat; out.chat_id = chat.id; out.chat_token = n.token; } }
    const sys = await ai.systemPrompt(me);
    if (!sys) return json(200, { fallback: true, reason: "no_data" });
    let turns = cleanTurns(b.history);
    if (chat) { const h = await sb("/rest/v1/ai_chat_messages?select=sender,body&chat_id=eq." + chat.id + "&order=id.desc&limit=10"); turns = rows(h).reverse().filter((m) => m.sender !== "system").map((m) => ({ role: m.sender === "customer" ? "user" : "model", text: m.body })); }
    turns.push({ role: "user", text: message });
    const sysText = sys.text + ai.voiceNote(voice), deadline = t0 + 12000;
    let g = await ai.generate(sysText, turns, deadline);
    if (!g.error && ai.badClaim(g.text) && Date.now() - t0 < 4500) { // draft claimed a cure/guarantee: ask once more for a safe answer in the same language before falling back
      const g2 = await ai.generate(sysText + "\n\nIMPORTANT: your previous draft contained a claim that is not allowed (cure, heal, guarantee or clinical proof). Answer again in the customer's language, without any such claim, using only the facts.", turns, deadline);
      if (!g2.error && !ai.badClaim(g2.text)) g = g2;
    }
    if (g.error) {
      const msg = ai.say(g.error === "busy" ? "busy" : "down", message, voice);
      return json(200, { fallback: true, reason: g.error, reply: msg, offer_handover: true, ...out });
    }
    console.log("ai-chat answered in", Date.now() - t0, "ms", g.model || g.error || "");
    const blocked = ai.badClaim(g.text); if (blocked) console.error("AI reply blocked by the safety check:", String(g.text).slice(0, 400));
    const reply = blocked ? ai.say("safe", message) : g.text;
    await save(reply);
    const lower = reply.toLowerCase(), ids = sys.products.filter((p) => lower.includes(String(p.name).toLowerCase())).map((p) => p.id).slice(0, 4);
    return json(200, { reply, sender: "ai", product_ids: ids, chat_id: chat && chat.id, ...out, ...(out.chat_token ? {} : {}) });
  }

  if (action === "handover") {
    if (b.share !== true) return json(400, { error: "Please agree to share this chat with our team." });
    const name = str(b.name, 100), phone = str(b.phone, 20), email = str(b.email, 120), note = str(b.note, 500);
    if (name.length < 2) return json(400, { error: "Please enter your name." });
    if (!/^\+?[0-9 -]{10,18}$/.test(phone) && !EMAIL.test(email)) return json(400, { error: "Please enter a phone number or an email address so we can reply." });
    if (email && !EMAIL.test(email)) return json(400, { error: "Please enter a valid email address." });
    if (!(await allowed(event, "aihand", 5, 3600))) return tooMany();
    const user = await getUser(event), me = user ? await getCustomer(user) : null;
    let chat = await loadChat(b), token = null;
    const info = { contact_name: name, contact_phone: phone || null, contact_email: email || null, handover_note: note || null, keep_history: true };
    if (chat) await sb("/rest/v1/ai_chats?id=eq." + chat.id, { method: "PATCH", body: { ...info, status: "waiting_human", updated_at: new Date().toISOString() } });
    else {
      const n = await newChat(me, { ...info, status: "waiting_human" }); if (!n) return json(500, { error: "Something went wrong. Please try again." });
      chat = n.chat; token = n.token;
      for (const t of cleanTurns(b.history)) await addMsg(chat.id, t.role === "model" ? "ai" : "customer", t.text);
    }
    await addMsg(chat.id, "system", "Customer asked for a human." + (note ? " Note: " + note : ""));
    return json(200, { chat_id: chat.id, ...(token ? { chat_token: token } : {}), reference: String(chat.id).slice(0, 8).toUpperCase(), message: "Thank you. Our team has your chat and will reply here soon." });
  }

  if (action === "poll") {
    const chat = await loadChat(b); if (!chat) return json(404, { error: "Chat not found." });
    const after = Math.max(0, Number(b.after) || 0);
    const m = await sb("/rest/v1/ai_chat_messages?select=id,sender,body,created_at&chat_id=eq." + chat.id + "&id=gt." + after + "&sender=in.(human,ai,system)&order=id.asc&limit=50");
    return json(200, { status: chat.status, messages: rows(m).filter((x) => x.sender === "human").map((x) => ({ id: x.id, sender: "human", body: x.body, created_at: x.created_at })) });
  }

  if (action === "mine" || action === "forget") {
    const user = await getUser(event), me = user ? await getCustomer(user) : null;
    if (action === "forget") {
      let n = 0; const chat = await loadChat(b);
      if (chat) { await sb("/rest/v1/ai_chats?id=eq." + chat.id, { method: "DELETE" }); n++; }
      if (me) { const r = await sb("/rest/v1/ai_chats?customer_id=eq." + me.id, { method: "DELETE", prefer: "return=representation" }); n += rows(r).length; }
      return json(200, { deleted: n });
    }
    if (!me) return json(401, { error: "Please log in." });
    const c = await sb("/rest/v1/ai_chats?select=id,status,created_at,messages:ai_chat_messages(id,sender,body,created_at)&customer_id=eq." + me.id + "&order=created_at.desc&limit=10");
    if (!c.ok) return dbError(c);
    return json(200, { chats: rows(c).map((x) => ({ ...x, messages: (x.messages || []).filter((m) => m.sender !== "system").sort((p, q) => p.id - q.id) })) });
  }
  return json(400, { error: "Unknown action." });
};
