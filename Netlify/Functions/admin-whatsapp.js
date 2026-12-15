// Staff only. WhatsApp settings, API test, and the customer message inbox.
// GET  /api/admin-whatsapp               -> settings + API status (never returns secrets)
// GET  /api/admin-whatsapp?view=inbox    -> conversations (latest message of each customer)
// GET  /api/admin-whatsapp?view=thread&wa_id=923...
// POST { action: "save" | "test" | "reply" }   save/test: owner and manager only; reply: any staff
const { json, sb, enc, readBody, str, getStaff, log } = require("./_lib");
const wa = require("./_whatsapp");
const { siteUrl } = require("./_notify");

const bad = (m) => json(400, { error: m });
const rows = (r) => (r && r.ok && Array.isArray(r.data) ? r.data : []);
const MGR = ["owner", "manager"];

exports.handler = async (event) => {
  const st = await getStaff(event);
  if (st.error) return st.error;
  const q = event.queryStringParameters || {};

  if (event.httpMethod === "GET") {
    if (q.view === "inbox") {
      const r = await sb("/rest/v1/whatsapp_messages?select=wa_id,direction,body,created_at&order=created_at.desc&limit=300");
      if (!r.ok) return json(200, { conversations: [], note: "The WhatsApp inbox table has not been created yet. Run phase8-whatsapp.sql in Supabase." });
      const seen = new Map();
      for (const m of rows(r)) if (!seen.has(m.wa_id)) seen.set(m.wa_id, { wa_id: m.wa_id, last_body: m.body, last_direction: m.direction, last_at: m.created_at });
      return json(200, { conversations: [...seen.values()].slice(0, 60) });
    }
    if (q.view === "thread") {
      const id = wa.normNumber(q.wa_id);
      if (!id) return bad("Invalid number.");
      const r = await sb("/rest/v1/whatsapp_messages?select=direction,body,created_at,status,staff&wa_id=eq." + enc(id) + "&order=created_at.asc&limit=100");
      return json(200, { wa_id: id, messages: rows(r) });
    }
    const c = await wa.getConfig();
    return json(200, { role: st.role, config: c, api_state: wa.apiState(c), env: wa.envChecklist(), webhook_url: siteUrl(event) + "/api/whatsapp-webhook",
      vars: { order_placed: "{{1}} first name, {{2}} order number", shipped: "{{1}} first name, {{2}} order number, {{3}} courier, {{4}} tracking number", delivered: "{{1}} first name, {{2}} order number" } });
  }
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });

  const b = readBody(event) || {};
  const action = str(b.action, 10), mgr = MGR.includes(st.role);

  if (action === "save") {
    if (!mgr) return json(403, { error: "Only owners and managers can change WhatsApp settings." });
    const cur = await wa.getConfig();
    const number = wa.normNumber(b.number);
    if (!number) return bad("Please enter a valid WhatsApp number with country code, for example +92 370 1242646.");
    const email = str(b.fallback_email, 120);
    if (email && !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(email)) return bad("Please enter a valid email address for the fallback contact.");
    const next = { ...cur, enabled: b.enabled !== false, number, greeting: str(b.greeting, 200) || wa.defaults().greeting, support_hours: str(b.support_hours, 120), fallback_email: email, ai_reply: b.ai_reply === true,
      notify: { ...cur.notify }, templates: { ...cur.templates } };
    for (const k of wa.KINDS) {
      next.notify[k] = !!(b.notify && b.notify[k]);
      const t = (b.templates && b.templates[k]) || {}, name = str(t.name, 100), lang = str(t.lang, 8) || "en";
      if (name && !wa.TEMPLATE.test(name)) return bad("Template names can use small letters, numbers and underscores only.");
      if (!wa.LANG.test(lang)) return bad("Template language looks like en or en_US.");
      if (next.notify[k] && !name) return bad("Add the approved template name before switching on that message.");
      next.templates[k] = { name, lang };
    }
    if (!(await wa.saveConfig(next))) return json(500, { error: "Something went wrong. Please try again." });
    await log(st.user.id, st.role, "whatsapp.settings", "setting", wa.KEY, { number: next.number, enabled: next.enabled });
    return json(200, { config: next, api_state: wa.apiState(next) });
  }

  if (action === "test") {
    if (!mgr) return json(403, { error: "Only owners and managers can run the API test." });
    if (!wa.envReady()) return bad("The WhatsApp API is not connected. Add WA_ACCESS_TOKEN and WA_PHONE_NUMBER_ID in Vercel first.");
    const to = wa.normNumber(b.to), name = str(b.template, 100) || "hello_world", lang = str(b.lang, 8) || "en_US";
    if (!to) return bad("Enter the number that should receive the test message.");
    if (!wa.TEMPLATE.test(name) || !wa.LANG.test(lang)) return bad("Check the template name and language.");
    const r = await wa.sendTemplate(to, name, lang, []);
    const cfg = await wa.getConfig();
    cfg.last_test = { ok: r.ok, at: new Date().toISOString(), to: "+" + to.slice(0, 4) + "******", template: name, error: r.ok ? null : r.error };
    await wa.saveConfig(cfg);
    await log(st.user.id, st.role, "whatsapp.test", "setting", wa.KEY, { ok: r.ok });
    return json(200, { ok: r.ok, error: r.ok ? null : r.error, api_state: wa.apiState(cfg), last_test: cfg.last_test });
  }

  if (action === "reply") {
    const id = wa.normNumber(b.wa_id), text = str(b.body, 1000);
    if (!id || !text) return bad("Please write a message.");
    if (!wa.envReady()) return bad("The WhatsApp API is not connected, so replies cannot be sent from here. Reply from the WhatsApp app instead.");
    // WhatsApp only allows free-text replies within 24 hours of the customer's last message
    const last = await sb("/rest/v1/whatsapp_messages?select=created_at&wa_id=eq." + enc(id) + "&direction=eq.in&order=created_at.desc&limit=1");
    const at = rows(last)[0] && new Date(rows(last)[0].created_at).getTime();
    if (!at || Date.now() - at > 24 * 3600 * 1000) return bad("The customer last wrote more than 24 hours ago, so WhatsApp does not allow a free message. Use the WhatsApp app or an approved template.");
    const r = await wa.sendText(id, text);
    await sb("/rest/v1/whatsapp_messages", { method: "POST", body: { wa_id: id, direction: "out", body: text, wamid: r.id || null, status: r.ok ? "sent" : "failed", staff: (st.user.email || "").slice(0, 80) } });
    if (!r.ok) return json(502, { error: "WhatsApp did not accept the message: " + r.error });
    await log(st.user.id, st.role, "whatsapp.reply", "conversation", id, {});
    return json(200, { sent: true });
  }
  return bad("Unknown action.");
};
