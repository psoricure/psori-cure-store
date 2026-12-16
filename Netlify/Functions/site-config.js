// Public. The website reads the WhatsApp number and greeting from here, so the number can be changed in the admin page without touching code.
const { json } = require("./_lib");
const wa = require("./_whatsapp");
const B = require("./_biz");

exports.handler = async (event) => {
  if (event.httpMethod !== "GET") return json(405, { error: "Method not allowed." });
  const c = await wa.getConfig();
  const [content, aic] = await Promise.all([B.getCfg("site_content"), B.getCfg("ai_config")]);
  return json(200, { content, ai_chat: aic.chat_enabled !== false, wa_enabled: !!c.enabled, wa_number: c.number, wa_greeting: c.greeting, support_hours: c.support_hours || "", fallback_email: c.fallback_email || "" });
};
