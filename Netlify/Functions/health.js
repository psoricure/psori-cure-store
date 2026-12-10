// Temporary check. Shows whether the settings are present and whether Supabase answers. Never shows the key itself. Delete after use.
const { json, base, key, sb } = require("./_lib");

exports.handler = async () => {
  const k = key() || "", u = base() || "";
  const out = {
    has_url: !!u,
    url_looks_right: /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(u),
    has_key: !!k,
    key_kind: k.startsWith("sb_secret_") ? "sb_secret (good)" : k.startsWith("sb_publishable_") ? "publishable (WRONG)" : k.startsWith("eyJ") ? "jwt (good)" : k ? "unknown" : "none"
  };
  if (out.has_url && out.has_key) {
    const c = await sb("/rest/v1/categories?select=id&limit=10");
    out.categories_status = c.status; out.categories_error = (c.data && c.data.code) || null; out.categories_found = Array.isArray(c.data) ? c.data.length : null;
    const a = await sb("/rest/v1/product_availability?select=product_id&limit=1");
    out.availability_status = a.status; out.availability_error = (a.data && a.data.code) || null;
  }
  return json(200, out);
};
