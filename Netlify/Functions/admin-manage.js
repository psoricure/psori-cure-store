// Owners and managers. Small management helpers that the older admin.js does not have.
// GET ?view=shipping | payments | settings | staff        POST { action }: shipping.zone | shipping.city | ai.save | content.save | staff.add | staff.role | staff.remove
// Payment view shows only whether each key exists (yes/no). It never returns a secret. Staff changes are owner only.
const { json, sb, enc, str, UUID, readBody, getStaff, allowed, tooMany, log, dbError, base, key } = require("./_lib");
const S = require("./_shop");
const B = require("./_biz");
const wa = require("./_whatsapp");
const ROLES = ["owner", "manager", "support"];
const num = (v, a, b) => { const n = Number(v); return Number.isFinite(n) && n >= a && n <= b ? n : null; };

exports.handler = async (event) => {
  const st = await getStaff(event); if (st.error) return st.error;
  if (!["owner", "manager"].includes(st.role)) return json(403, { error: "Only owners and managers can use this." });
  if (event.httpMethod === "GET") {
    const view = str((event.queryStringParameters || {}).view, 12);
    if (view === "shipping") { const [z, c] = await Promise.all([sb("/rest/v1/shipping_zones?select=*&order=country_code"), sb("/rest/v1/shipping_city_rates?select=*&order=city&limit=200")]); return json(200, { zones: S.rows(z), cities: S.rows(c) }); }
    if (view === "payments") {
      const w = await wa.getConfig(), e = (k) => !!process.env[k];
      return json(200, { methods: [{ name: "Cash on delivery", on: true, note: "Default. No payment is collected online." }, { name: "Safepay (cards / wallets)", on: e("SAFEPAY_API_KEY") && e("SAFEPAY_SECRET"), note: e("SAFEPAY_API_KEY") ? "Keys are set in Vercel." : "Keys not set in Vercel." }],
        services: [{ name: "Email (Brevo)", on: e("BREVO_API_KEY") && e("MAIL_FROM") }, { name: "AI (Gemini)", on: e("GEMINI_API_KEY") }, { name: "Scheduled jobs secret (CRON_SECRET)", on: e("CRON_SECRET") }, { name: "WhatsApp Cloud API", on: wa.apiState(w) === "working", note: "State: " + wa.apiState(w) }], note: "Keys are changed only in the Vercel settings. They are never shown here." });
    }
    if (view === "settings") return json(200, { ai: await B.getCfg("ai_config"), content: await B.getCfg("site_content"), ai_ready: !!process.env.GEMINI_API_KEY });
    if (view === "staff") {
      if (st.role !== "owner") return json(403, { error: "Only the owner can manage staff." });
      const a = S.rows(await sb("/rest/v1/admin_users?select=user_id,role")), out = [];
      for (const x of a) { let email = null; try { const r = await fetch(base() + "/auth/v1/admin/users/" + x.user_id, { headers: { apikey: key(), Authorization: "Bearer " + key() } }); if (r.ok) email = (await r.json()).email; } catch (e) {} out.push({ user_id: x.user_id, role: x.role, email, you: x.user_id === st.user.id }); }
      return json(200, { staff: out });
    }
    return json(400, { error: "Unknown view." });
  }
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  const b = readBody(event); if (!b) return json(400, { error: "Invalid request." });
  if (!(await allowed(event, "adminmanage", 60, 3600))) return tooMany();
  const action = str(b.action, 16), bad = (m) => json(400, { error: m });
  const upsert = async (table, id, body, entity) => { const r = await sb("/rest/v1/" + table + "?id=eq." + enc(id), { method: "PATCH", prefer: "return=representation", body }); if (!r.ok) return dbError(r); if (!r.data || !r.data[0]) return json(404, { error: "Not found." }); await log(st.user.id, st.role, action, entity, id, body); return json(200, r.data[0]); };

  if (action === "shipping.zone" || action === "shipping.city") {
    const fee = num(b.fee ?? b.base_fee, 0, 100000), free = b.free_over === "" || b.free_over == null ? null : num(b.free_over, 0, 10000000);
    if (fee === null || free === undefined) return bad("Please enter valid amounts.");
    if (!b.id) return bad("Choose a row to edit.");
    return action === "shipping.zone" ? upsert("shipping_zones", b.id, { base_fee: fee, free_over: free, is_active: b.is_active !== false }, "shipping") : upsert("shipping_city_rates", b.id, { fee, free_over: free, is_active: b.is_active !== false }, "shipping");
  }
  if (action === "ai.save") { const cur = await B.getCfg("ai_config"), next = { chat_enabled: b.chat_enabled !== false, shop_tools_enabled: b.shop_tools_enabled !== false, daily_limit: num(b.daily_limit, 20, 5000) ?? cur.daily_limit }; if (!(await B.saveCfg("ai_config", next))) return json(500, { error: "Could not save." }); await log(st.user.id, st.role, action, "settings", "ai_config", next); return json(200, next); }
  if (action === "content.save") {
    const next = { announcement: str(b.announcement, 160), hero_title: str(b.hero_title, 90), hero_text: str(b.hero_text, 240) };
    if (B.claim(Object.values(next).join(" "))) return bad("Website text cannot contain medical or guarantee-style claims (cure, heal, guaranteed...).");
    if (!(await B.saveCfg("site_content", next))) return json(500, { error: "Could not save." }); await log(st.user.id, st.role, action, "settings", "site_content", next); return json(200, next);
  }
  if (action.startsWith("staff.")) {
    if (st.role !== "owner") return json(403, { error: "Only the owner can manage staff." });
    const owners = S.rows(await sb("/rest/v1/admin_users?select=user_id&role=eq.owner")).length;
    if (action === "staff.add") {
      const email = str(b.email, 120).toLowerCase(), role = b.role; if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !ROLES.includes(role)) return bad("Enter a valid email and role.");
      let id = null; try { const r = await fetch(base() + "/auth/v1/admin/users?per_page=200", { headers: { apikey: key(), Authorization: "Bearer " + key() } }); if (r.ok) { const j = await r.json(); id = ((j.users || []).find((u) => String(u.email).toLowerCase() === email) || {}).id; } } catch (e) {}
      if (!id) return bad("This person has no account yet. Ask them to register on the website first, then add them here.");
      const r = await sb("/rest/v1/admin_users?on_conflict=user_id", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: { user_id: id, role } }); if (!r.ok) return dbError(r);
      await log(st.user.id, st.role, action, "staff", id, { role }); return json(200, { ok: true });
    }
    if (!UUID.test(String(b.user_id || ""))) return bad("Staff member not found.");
    const t = S.rows(await sb("/rest/v1/admin_users?select=role&user_id=eq." + enc(b.user_id)))[0]; if (!t) return json(404, { error: "Staff member not found." });
    if (action === "staff.role") { if (!ROLES.includes(b.role)) return bad("Choose a role."); if (t.role === "owner" && b.role !== "owner" && owners <= 1) return bad("There must always be at least one owner."); const r = await sb("/rest/v1/admin_users?user_id=eq." + enc(b.user_id), { method: "PATCH", body: { role: b.role } }); if (!r.ok) return dbError(r); await log(st.user.id, st.role, action, "staff", b.user_id, { role: b.role }); return json(200, { ok: true }); }
    if (action === "staff.remove") { if (b.user_id === st.user.id) return bad("You cannot remove yourself."); if (t.role === "owner" && owners <= 1) return bad("There must always be at least one owner."); const r = await sb("/rest/v1/admin_users?user_id=eq." + enc(b.user_id), { method: "DELETE" }); if (!r.ok) return dbError(r); await log(st.user.id, st.role, action, "staff", b.user_id, {}); return json(200, { ok: true }); }
  }
  return bad("Unknown action.");
};
