// Public. The website reads the WhatsApp number and greeting from here, so the number can be changed in the admin page without touching code.
const { json } = require("./_lib");
const wa = require("./_whatsapp");

exports.handler = async (event) => {
  if (event.httpMethod !== "GET") return json(405, { error: "Method not allowed." });
  const c = await wa.getConfig();
  return json(200, { wa_enabled: !!c.enabled, wa_number: c.number, wa_greeting: c.greeting, support_hours: c.support_hours || "", fallback_email: c.fallback_email || "" });
};
