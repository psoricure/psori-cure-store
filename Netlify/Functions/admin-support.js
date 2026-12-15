// Staff only. Support inbox for website chats (AI and human) and contact-form messages.
// GET  /api/admin-support                -> chats (waiting for a human first) + contact-form messages
// GET  /api/admin-support?chat=<id>      -> one chat with every message, each labelled AI / customer / team
// POST { action: "reply", chat_id, body } | { action: "close", chat_id } | { action: "reopen", chat_id }
const { json, sb, readBody, str, UUID, getStaff, log } = require("./_lib");

const rows = (r) => (r && r.ok && Array.isArray(r.data) ? r.data : []);
const bad = (m) => json(400, { error: m });
const ORDER = { waiting_human: 0, human: 1, ai: 2, closed: 3 };

exports.handler = async (event) => {
  const st = await getStaff(event);
  if (st.error) return st.error;
  const q = event.queryStringParameters || {};

  if (event.httpMethod === "GET") {
    if (q.chat) {
      if (!UUID.test(q.chat)) return bad("Invalid chat.");
      const c = await sb("/rest/v1/ai_chats?select=id,status,contact_name,contact_phone,contact_email,handover_note,customer_id,keep_history,created_at&id=eq." + q.chat);
      if (!rows(c)[0]) return json(404, { error: "Chat not found." });
      const m = await sb("/rest/v1/ai_chat_messages?select=id,sender,body,staff,created_at&chat_id=eq." + q.chat + "&order=id.asc&limit=300");
      return json(200, { chat: rows(c)[0], messages: rows(m) });
    }
    const c = await sb("/rest/v1/ai_chats?select=id,status,contact_name,contact_phone,contact_email,handover_note,customer_id,updated_at,created_at,messages:ai_chat_messages(sender,body,created_at)&order=updated_at.desc&limit=60");
    const chats = rows(c).map((x) => { const ms = (x.messages || []).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))), last = ms[ms.length - 1] || {};
      return { id: x.id, status: x.status, name: x.contact_name, phone: x.contact_phone, email: x.contact_email, note: x.handover_note, registered: !!x.customer_id, updated_at: x.updated_at, last_sender: last.sender || null, last_body: last.body || "", count: ms.length }; })
      .sort((a, b) => (ORDER[a.status] - ORDER[b.status]) || String(b.updated_at).localeCompare(String(a.updated_at)));
    const f = await sb("/rest/v1/support_conversations?select=id,subject,status,contact_name,contact_phone,contact_email,created_at,messages:support_messages(sender,body,created_at)&order=created_at.desc&limit=40");
    return json(200, { role: st.role, chats, forms: rows(f).map((x) => ({ id: x.id, subject: x.subject, name: x.contact_name, phone: x.contact_phone, email: x.contact_email, created_at: x.created_at, body: ((x.messages || [])[0] || {}).body || "" })), tables_ready: c.ok });
  }
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });

  const b = readBody(event) || {}, action = str(b.action, 10);
  if (!UUID.test(String(b.chat_id || ""))) return bad("Invalid chat.");
  const c = await sb("/rest/v1/ai_chats?select=id,status&id=eq." + b.chat_id);
  const chat = rows(c)[0]; if (!chat) return json(404, { error: "Chat not found." });
  if (action === "reply") {
    const body = str(b.body, 1000); if (!body) return bad("Please write a reply.");
    if (chat.status === "closed") return bad("This chat is closed. Reopen it first.");
    const m = await sb("/rest/v1/ai_chat_messages", { method: "POST", body: { chat_id: chat.id, sender: "human", body, staff: (st.user.email || "team").slice(0, 80) } });
    if (!m.ok) return json(500, { error: "Something went wrong. Please try again." });
    await sb("/rest/v1/ai_chats?id=eq." + chat.id, { method: "PATCH", body: { status: "human", updated_at: new Date().toISOString() } });
    await log(st.user.id, st.role, "support.reply", "chat", chat.id, {});
    return json(200, { sent: true });
  }
  if (action === "close" || action === "reopen") {
    const status = action === "close" ? "closed" : "human";
    await sb("/rest/v1/ai_chats?id=eq." + chat.id, { method: "PATCH", body: { status, updated_at: new Date().toISOString() } });
    if (action === "close") await sb("/rest/v1/ai_chat_messages", { method: "POST", body: { chat_id: chat.id, sender: "system", body: "Chat closed by our team." } });
    await log(st.user.id, st.role, "support." + action, "chat", chat.id, {});
    return json(200, { status });
  }
  return bad("Unknown action.");
};
