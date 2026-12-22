// Skin Diary. Logged-in customers keep a private daily note: itching, dryness and redness from 0 to 10, plus an optional short note.
// GET -> their last 90 entries.  POST { action:"save", date, itch, dryness, redness, note }  or  { action:"delete", id }
// It is only a personal log. It gives no diagnosis and no advice.
const { json, sb, enc, str, readBody, getUser, getCustomer, allowed, tooMany, UUID } = require("./_lib");

const score = (v) => { const n = Number(v); return Number.isInteger(n) && n >= 0 && n <= 10 ? n : null; };

exports.handler = async (event) => {
  const user = await getUser(event); if (!user) return json(401, { error: "Please log in to use your Skin Diary." });
  const me = await getCustomer(user); if (!me) return json(400, { error: "Please complete your profile first." });
  if (!(await allowed(event, "diary", 60, 3600))) return tooMany();

  if (event.httpMethod === "GET") {
    const r = await sb("/rest/v1/skin_diary?select=id,entry_date,itch,dryness,redness,note&customer_id=eq." + enc(me.id) + "&order=entry_date.desc&limit=90");
    if (!r.ok) return json(200, { entries: [], setup: true });
    return json(200, { entries: r.data });
  }
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  const b = readBody(event) || {}, action = str(b.action, 8);

  if (action === "delete") {
    if (!UUID.test(b.id || "")) return json(400, { error: "Invalid entry." });
    const r = await sb("/rest/v1/skin_diary?id=eq." + enc(b.id) + "&customer_id=eq." + enc(me.id), { method: "DELETE", prefer: "return=minimal" });
    return r.ok ? json(200, { ok: true }) : json(500, { error: "Could not delete the entry." });
  }
  if (action !== "save") return json(400, { error: "Unknown action." });

  const date = String(b.date || ""), itch = score(b.itch), dryness = score(b.dryness), redness = score(b.redness);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date))) return json(400, { error: "Please choose a valid date." });
  const t = Date.parse(date + "T00:00:00Z"), now = Date.now();
  if (t > now + 86400000) return json(400, { error: "The date cannot be in the future." });
  if (t < now - 366 * 86400000) return json(400, { error: "That date is too far back." });
  if (itch === null || dryness === null || redness === null) return json(400, { error: "Please give each score from 0 to 10." });
  const note = str(b.note, 300) || null;
  const r = await sb("/rest/v1/skin_diary?on_conflict=customer_id,entry_date", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: { customer_id: me.id, entry_date: date, itch, dryness, redness, note } });
  if (!r.ok) return json(500, { error: "Could not save. Please try again in a minute." });
  return json(200, { ok: true });
};
