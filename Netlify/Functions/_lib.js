// Shared helpers. Secrets come only from Netlify environment variables, never from the website code.
const base = () => process.env.SUPABASE_URL;
const key = () => process.env.SUPABASE_SERVICE_ROLE_KEY;

const json = (status, body, extra = {}) => ({
  statusCode: status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extra },
  body: JSON.stringify(body)
});

async function sb(path, { method = "GET", body, prefer } = {}) {
  if (!base() || !key()) return { ok: false, status: 500, data: { message: "not configured" } };
  const res = await fetch(base() + path, {
    method,
    // New-style secret keys (sb_secret_...) go in "apikey" only. Old JWT service_role keys also go in Authorization.
    headers: { apikey: key(), ...(key().startsWith("sb_") ? {} : { Authorization: "Bearer " + key() }), "Content-Type": "application/json", ...(prefer ? { Prefer: prefer } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  let data = null;
  try { data = await res.json(); } catch (e) { /* empty body */ }
  return { ok: res.ok, status: res.status, data };
}
const rpc = (fn, args) => sb("/rest/v1/rpc/" + fn, { method: "POST", body: args });

function readBody(event) {
  if (!event.body || event.body.length > 10000) return null;
  try { const b = JSON.parse(event.body); return b && typeof b === "object" && !Array.isArray(b) ? b : null; } catch (e) { return null; }
}
const str = (v, max) => String(v == null ? "" : v).trim().slice(0, max);

// Messages starting with "PC:" are safe, customer-friendly validation errors raised by the database.
function dbError(r) {
  const m = r && r.data && r.data.message;
  if (typeof m === "string" && m.startsWith("PC:")) return json(400, { error: m.slice(3) });
  console.error("Database error:", r && r.status, m);
  return json(500, { error: "Something went wrong. Please try again." });
}
module.exports = { base, key, json, sb, rpc, readBody, str, dbError };
