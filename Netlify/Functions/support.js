// Contact form: POST { name, phone, email, subject, message }. Saved for the support team; nothing private is sent back.
const { json, sb, readBody, str, dbError, allowed, tooMany, getUser, getCustomer } = require("./_lib");
const EMAIL = /^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$/;

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  const b = readBody(event);
  if (!b || b.website) return json(400, { error: "Invalid request." }); // "website" is a hidden field only bots fill in
  const name = str(b.name, 100), phone = str(b.phone, 20), email = str(b.email, 120), message = str(b.message, 2000), subject = str(b.subject, 120);
  if (name.length < 2) return json(400, { error: "Please enter your name." });
  if (!/^\+?[0-9 -]{10,18}$/.test(phone) && !EMAIL.test(email)) return json(400, { error: "Please enter a phone number or an email address so we can reply." });
  if (email && !EMAIL.test(email)) return json(400, { error: "Please enter a valid email address." });
  if (message.length < 5) return json(400, { error: "Please write your message." });
  if (!(await allowed(event, "support", 5, 3600))) return tooMany();

  const user = await getUser(event);
  const me = user ? await getCustomer(user) : null;
  const c = await sb("/rest/v1/support_conversations", { method: "POST", prefer: "return=representation",
    body: { customer_id: me ? me.id : null, channel: "web", subject: subject || "Website message", contact_name: name, contact_phone: phone || null, contact_email: email || null } });
  if (!c.ok) return dbError(c);
  const id = c.data[0].id;
  const m = await sb("/rest/v1/support_messages", { method: "POST", body: { conversation_id: id, sender: "customer", body: message } });
  if (!m.ok) return dbError(m);
  return json(201, { reference: id.slice(0, 8).toUpperCase(), message: "Thank you! We have received your message and will reply soon." });
};
