// Shared helpers. Secrets come only from Netlify environment variables, never from the website code.
// Extra spaces, quotes, a trailing "/" or "/rest/v1" pasted into the settings are cleaned up automatically.
const clean = (v) => String(v || "").trim().replace(/^["']+|["']+$/g, "").trim();
const base = () => clean(process.env.SUPABASE_URL).replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
const key = () => clean(process.env.SUPABASE_SERVICE_ROLE_KEY);

const json = (status, body, extra = {}) => ({
  statusCode: status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extra },
  body: JSON.stringify(body)
});

// New-style secret keys (sb_secret_...) go in "apikey" only. Old JWT service_role keys also go in Authorization.
const serverHeaders = () => ({ apikey: key(), ...(key().startsWith("sb_") ? {} : { Authorization: "Bearer " + key() }) });

async function sb(path, { method = "GET", body, prefer, headers = {} } = {}) {
  if (!base() || !key()) return { ok: false, status: 500, data: { message: "not configured" } };
  let res;
  try {
    res = await fetch(base() + path, {
      method,
      headers: { ...serverHeaders(), "Content-Type": "application/json", ...(prefer ? { Prefer: prefer } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch (e) {
    return { ok: false, status: 502, data: { message: "network: " + e.message } };
  }
  let data = null;
  try { data = await res.json(); } catch (e) { /* empty body */ }
  return { ok: res.ok, status: res.status, data };
}
const rpc = (fn, args) => sb("/rest/v1/rpc/" + fn, { method: "POST", body: args });
const enc = encodeURIComponent;

function readBody(event, max) {
  if (!event.body || event.body.length > (max || 20000)) return null;
  try { const b = JSON.parse(event.body); return b && typeof b === "object" && !Array.isArray(b) ? b : null; } catch (e) { return null; }
}
const str = (v, max) => String(v == null ? "" : v).trim().slice(0, max);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9-]{1,64}$/;

// Messages starting with "PC:" are safe, customer-friendly validation errors raised by the database.
function dbError(r) {
  const m = r && r.data && r.data.message;
  if (typeof m === "string" && m.startsWith("PC:")) return json(400, { error: m.slice(3) });
  console.error("Database error:", r && r.status, m || (r && r.data && JSON.stringify(r.data)));
  return json(500, { error: "Something went wrong. Please try again." });
}

// ===== Spam protection =====
function clientIp(event) {
  const h = event.headers || {};
  return String(h["x-nf-client-connection-ip"] || (h["x-forwarded-for"] || "").split(",")[0] || "unknown").trim().slice(0, 64);
}
// true = allowed. If the limiter itself fails, the request is allowed so the shop keeps working.
async function allowed(event, name, max, windowSeconds) {
  const r = await rpc("hit_rate_limit", { p_key: name + ":" + clientIp(event), p_limit: max, p_window_seconds: windowSeconds });
  if (!r.ok) { console.error("Rate limit check failed:", r.status); return true; }
  return r.data !== false;
}
const tooMany = () => json(429, { error: "Too many requests. Please wait a few minutes and try again." });

// ===== Logged-in users and staff =====
function bearer(event) {
  const h = event.headers || {};
  return ((h.authorization || h.Authorization || "").match(/^Bearer (.+)$/) || [])[1] || null;
}
async function getUser(event) {
  const token = bearer(event);
  if (!token || token.length > 4000 || !base() || !key()) return null;
  try {
    const u = await fetch(base() + "/auth/v1/user", { headers: { apikey: key(), Authorization: "Bearer " + token } });
    const user = u.ok ? await u.json() : null;
    return user && UUID.test(user.id || "") ? user : null;
  } catch (e) { return null; }
}
async function getStaff(event) {
  const user = await getUser(event);
  if (!user) return { error: json(401, { error: "Please log in." }) };
  const r = await sb("/rest/v1/admin_users?select=role&user_id=eq." + user.id);
  const role = r.ok && r.data && r.data[0] && r.data[0].role;
  if (!role) return { error: json(403, { error: "You do not have access." }) };
  return { user, role };
}
async function getCustomer(user) {
  const r = await sb("/rest/v1/customers?select=id,full_name,phone,email&auth_user_id=eq." + user.id);
  return r.ok && r.data && r.data[0] ? r.data[0] : null;
}
const log = (actor, role, action, entity, entityId, details = {}) =>
  sb("/rest/v1/activity_logs", { method: "POST", body: { actor_id: actor || null, actor_role: role || null, action, entity, entity_id: entityId == null ? null : String(entityId), details } });

module.exports = { base, key, clean, json, sb, rpc, enc, readBody, str, UUID, SLUG, dbError, clientIp, allowed, tooMany, bearer, getUser, getStaff, getCustomer, log };
