// Phase 10: advanced AI shopping. One endpoint, many actions. Every product, price and ingredient comes from the live catalogue.
// GET -> { ai, concerns }.   POST { action, lang?: "en"|"ur"|"roman", ... }
//   find {query}  quiz {answers}  recommend {recent[]}  compare {ids[]}  gift {budget, concern?}  bundles {product_id}  ingredients {name?}  visual {image}
//   memory_get / memory_save {enabled, prefs, reminder_optin} / memory_disable / memory_delete          (logged-in customers only)
//   reminder_list / reminder_add {product_id, days} / reminder_cancel {id}                              (needs marketing consent)
// The AI only rewrites verified facts. Without GEMINI_API_KEY every feature still works with built-in matching (visual search needs the key).
const { json, sb, enc, str, UUID, SLUG, allowed, tooMany, getUser, getCustomer, dbError } = require("./_lib");
const ai = require("./_ai");
const S = require("./_shop");

const LANG = new Set(["en", "ur", "roman"]);
const DAILY = () => Math.max(20, Number(process.env.AI_DAILY_LIMIT) || 400);
const STOP = new Set(["the", "for", "and", "with", "something", "need", "want", "looking", "best", "good", "please", "mujhe", "chahiye", "kuch", "under", "below", "budget", "pkr", "any", "that", "have", "can", "you"]);
const words = (q) => String(q || "").toLowerCase().split(/[^a-z0-9؀-ۿ]+/).filter((w) => w.length > 2 && !/^\d+$/.test(w) && !STOP.has(w));
const aiOk = async () => ai.configured() && (await allowed({ headers: { "x-nf-client-connection-ip": "all-visitors" } }, "aiday", DAILY(), 86400));

async function bundleList(cat) {
  const r = await sb("/rest/v1/bundles?select=slug,name,description,discount_type,discount_value,items:bundle_items(quantity,product:products(id,name,price,is_active))&is_active=eq.true&order=sort_order");
  if (!r.ok || !Array.isArray(r.data)) return [];
  const out = [];
  for (const b of r.data) {
    const items = (b.items || []).filter((i) => i.product && i.product.is_active);
    if (!items.length || items.length !== (b.items || []).length || items.reduce((s, i) => s + i.quantity, 0) < 2) continue;
    const normal = items.reduce((s, i) => s + Number(i.product.price) * i.quantity, 0);
    const save = b.discount_type === "percent" ? Math.round(normal * Math.min(Number(b.discount_value), 100)) / 100 : Math.min(Number(b.discount_value), normal);
    if (items.some((i) => (cat.find((p) => p.id === i.product.id) || {}).inStock === false)) continue;
    out.push({ slug: b.slug, name: b.name, description: b.description, product_ids: items.map((i) => i.product.id), normal_price: normal, saving: save, bundle_price: normal - save });
  }
  return out;
}

// ---------- shopping memory (the customer's own choices only; no names, addresses, phone numbers or health details) ----------
const memRow = async (me) => { const r = await sb("/rest/v1/shopping_memory?select=*&customer_id=eq." + me.id); return { ok: r.ok, row: S.rows(r)[0] || null }; };
function cleanPrefs(p, cat) {
  p = p && typeof p === "object" ? p : {};
  const cats = new Set(cat.map((x) => x.category));
  return {
    concerns: (Array.isArray(p.concerns) ? p.concerns : []).filter((k) => S.CONCERN_KEYS.includes(k)).slice(0, 7),
    categories: (Array.isArray(p.categories) ? p.categories : []).map((c) => str(c, 80)).filter((c) => cats.has(c)).slice(0, 6),
    budget_max: Math.max(0, Math.min(100000, Math.round(Number(p.budget_max) || 0))) || null,
    language: LANG.has(p.language) ? p.language : "en"
  };
}
async function me(event) { const u = await getUser(event); return u ? getCustomer(u) : null; }

exports.handler = async (event) => {
  if (event.httpMethod === "GET") return json(200, { ai: ai.configured(), concerns: S.CONCERN_KEYS.map((k) => ({ key: k, label: S.CONCERNS[k].label })) });
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  let b = null; const raw = event.isBase64Encoded && event.body ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
  if (raw && raw.length <= 3200000) { try { b = JSON.parse(raw); } catch (e) { b = null; } }
  if (!b || typeof b !== "object" || Array.isArray(b)) return json(400, { error: "Please try again." });
  const action = str(b.action, 20), lang = LANG.has(b.lang) ? b.lang : "en";
  if (!action) return json(400, { error: "Unknown action." });
  if (!(await allowed(event, action === "visual" ? "aishopimg" : "aishop", action === "visual" ? 8 : 60, 600))) return tooMany();

  const cat = await S.loadCatalogue();
  if (!cat) return json(503, { error: "Products are not available right now. Please try again in a minute." });
  const byId = Object.fromEntries(cat.map((p) => [p.id, p]));
  const finish = async (ranked, goal) => { // ranked = [{p, reason}] -> cards, with friendlier wording when the AI is available
    const items = ranked.map((x) => S.card(x.p, x.reason));
    if (items.length && (lang !== "en" || b.friendly === true) && (await aiOk())) { const f = await S.friendlyReasons(items, lang, goal); if (f) items.forEach((i) => { if (f[i.id]) i.reason = f[i.id]; }); }
    return items;
  };

  // ----- product finder (text and voice) -----
  if (action === "find") {
    const q = str(b.query, 300); if (q.length < 2) return json(400, { error: "Please tell us what you are looking for." });
    const budget = Number(b.budget) > 0 ? Number(b.budget) : S.parseBudget(q), tags = S.tagsFromText(q);
    const results = await finish(S.rank(cat, { tags, words: words(q), budget }), q);
    return json(200, { results, budget, message: results.length ? "" : "We could not find a match. Try other words, or ask our team on WhatsApp." });
  }

  // ----- discovery quiz -----
  if (action === "quiz") {
    const a = b.answers && typeof b.answers === "object" ? b.answers : {};
    const AREA = { scalp: "scalp", body: "dryness", face: "face", bath: "bath", navel: "navel" };
    const tags = [S.CONCERN_KEYS.includes(a.concern) ? a.concern : null, AREA[a.area] || null].filter(Boolean);
    if (!tags.length) return json(400, { error: "Please answer at least one question." });
    const budget = Number(a.budget) > 0 ? Number(a.budget) : null;
    const ranked = S.rank(cat, { tags: [...new Set(tags)], budget, limit: 3 });
    return json(200, { results: await finish(ranked, "quiz: " + tags.join(", ")), message: ranked.length ? "" : "No product matches those answers within your budget. Try a higher budget, or ask our team." });
  }

  // ----- personalised recommendations -----
  if (action === "recommend") {
    const recent = (Array.isArray(b.recent) ? b.recent : []).filter((id) => byId[id]).slice(0, 8);
    let tags = [], budget = null, boost = [], bought = [], used = [];
    const c = await me(event), m = c ? await memRow(c) : { row: null };
    if (m.row && m.row.enabled) {
      const p = cleanPrefs(m.row.prefs, cat); tags = p.concerns; budget = p.budget_max; boost = p.categories; if (tags.length) used.push("your saved preferences");
      const o = await sb("/rest/v1/orders?select=items:order_items(product_name)&customer_id=eq." + c.id + "&order=created_at.desc&limit=10");
      const names = new Set(S.rows(o).flatMap((x) => (x.items || []).map((i) => String(i.product_name).toLowerCase())));
      bought = cat.filter((p) => names.has(p.name.toLowerCase())).map((p) => p.id); if (bought.length) { boost.push(...cat.filter((p) => bought.includes(p.id)).map((p) => p.category)); used.push("your past orders"); }
    }
    if (recent.length) { boost.push(...recent.map((id) => byId[id].category)); used.push("products you viewed"); }
    const signal = used.length > 0;
    let ranked = S.rank(cat, { tags, budget, exclude: [...recent, ...bought], boostCats: boost, limit: 4 });
    if (!ranked.length) ranked = cat.filter((p) => p.inStock !== false && !recent.includes(p.id)).slice(0, 3).map((p) => ({ p, reason: p.category + "." }));
    const items = await finish(ranked, "personal picks");
    const note = signal ? "Picked using " + used.join(", ") + "." : "Sign in and turn on shopping memory, or take the quick quiz, for picks that suit you.";
    return json(200, { results: items, personalised: signal, memory_on: !!(m.row && m.row.enabled), logged_in: !!c, message: note });
  }

  // ----- comparison -----
  if (action === "compare") {
    const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map(String))].filter((id) => byId[id]).slice(0, 3);
    if (ids.length < 2) return json(400, { error: "Please choose two or three products to compare." });
    const ps = ids.map((id) => byId[id]), lower = ps.map((p) => p.ingredients.map((i) => i.toLowerCase()));
    const shared = ps[0].ingredients.filter((i) => lower.every((l) => l.includes(i.toLowerCase())));
    const unique = Object.fromEntries(ps.map((p, n) => [p.id, p.ingredients.filter((i) => !lower.some((l, k) => k !== n && l.includes(i.toLowerCase())))]));
    const cheap = [...ps].sort((a, z) => a.price - z.price)[0], dear = [...ps].sort((a, z) => z.price - a.price)[0];
    const points = []; if (cheap.price !== dear.price) points.push(cheap.name + " is the lowest price (" + cheap.currency + " " + cheap.price + "); " + dear.name + " is the highest (" + dear.currency + " " + dear.price + ").");
    points.push(shared.length ? "Shared ingredients: " + shared.join(", ") + "." : "These products do not share any listed ingredients.");
    if (new Set(ps.map((p) => p.category)).size === ps.length) points.push("They are different types of product: " + ps.map((p) => p.name + " (" + p.category + ")").join(", ") + ".");
    const table = [["Price", ps.map((p) => p.currency + " " + p.price)], ["Type", ps.map((p) => p.category)], ["Availability", ps.map(S.stockText)], ["Ingredients", ps.map((p) => p.ingredients.join(", ") || "Not listed")],
      ["How to use", ps.map((p) => p.howTo || p.howToNote || "To be confirmed")], ["Precautions", ps.map((p) => p.precautions || "See product page")]].map(([label, values]) => ({ label, values }));
    let summary = null;
    if (await aiOk()) summary = await S.summarise("Language: " + ({ en: "English", ur: "Urdu", roman: "Roman Urdu" }[lang]) + ". Explain in plain words the main differences between these products for a shopper. Use only these facts:\n" + JSON.stringify(ps.map((p) => ({ name: p.name, price: p.price, type: p.category, description: p.description, ingredients: p.ingredients }))));
    return json(200, { products: ps.map((p) => S.card(p, "")), table, shared, unique, points, summary });
  }

  // ----- gift finder -----
  if (action === "gift") {
    const budget = Math.round(Number(b.budget) || 0); if (budget < 500 || budget > 100000) return json(400, { error: "Please enter a budget between 500 and 100,000 PKR." });
    const tags = S.CONCERN_KEYS.includes(b.concern) ? [b.concern] : [], pool = cat.filter((p) => p.inStock !== false && p.price <= budget);
    const rel = (p) => (tags.length ? S.rank([p], { tags }).length : 1), sets = [];
    const pick = (start, cur) => { if (cur.length) sets.push(cur.slice()); if (cur.length === 3) return; for (let i = start; i < pool.length; i++) { const t = cur.reduce((s, x) => s + x.price, 0) + pool[i].price; if (t <= budget) pick(i + 1, [...cur, pool[i]]); } };
    pick(0, []);
    const val = (set) => set.reduce((s, p) => s + rel(p), 0) * 10 + new Set(set.map((p) => p.category)).size * 3 + set.length;
    const top = sets.sort((a, z) => val(z) - val(a) || z.reduce((s, p) => s + p.price, 0) - a.reduce((s, p) => s + p.price, 0)).slice(0, 3)
      .map((set) => ({ products: set.map((p) => S.card(p, "")), total: set.reduce((s, p) => s + p.price, 0), note: set.length > 1 ? "A mix of " + [...new Set(set.map((p) => p.category))].join(" and ").toLowerCase() + "." : "A single product." }));
    const bundles = (await bundleList(cat)).filter((x) => x.bundle_price <= budget).slice(0, 2).map((x) => ({ ...x, products: x.product_ids.map((id) => S.card(byId[id], "")) }));
    return json(200, { suggestions: top, bundles, message: top.length ? "To add a gift note, message our team on WhatsApp after you order." : "Nothing fits that budget yet. Try a higher budget." });
  }

  // ----- bundles and pairings -----
  if (action === "bundles") {
    const p = byId[str(b.product_id, 64)]; if (!p) return json(400, { error: "Product not found." });
    const bundles = (await bundleList(cat)).filter((x) => x.product_ids.includes(p.id)).map((x) => ({ ...x, products: x.product_ids.map((id) => S.card(byId[id], "")) }));
    const pairs = cat.filter((x) => x.id !== p.id && x.inStock !== false && x.category !== p.category).slice(0, 3)
      .map((x) => ({ product: S.card(x, "A different type of product from " + p.name + " (" + x.category + ")."), combined_price: p.price + x.price }));
    return json(200, { bundles, pairings: pairs, note: "Bundle prices are the real store bundles. Pairings are suggestions only and have no discount." });
  }

  // ----- ingredient explorer -----
  if (action === "ingredients") {
    const map = S.ingredientMap(cat), name = str(b.name, 80).toLowerCase();
    const list = name ? map.filter((i) => i.name.toLowerCase().includes(name)) : map;
    return json(200, { ingredients: list, allergen_note: "Products may contain tree nuts, citrus or oats. If you have an allergy, check the list and ask your doctor.", note: S.NOTE });
  }

  // ----- visual (photo) search -----
  if (action === "visual") {
    if (!ai.configured()) return json(503, { error: "Photo search is not switched on yet. Please type what you are looking for." });
    const m = typeof b.image === "string" && b.image.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!m) return json(400, { error: "Please choose a JPG, PNG or WebP photo." });
    if (m[2].length > 2800000) return json(400, { error: "This photo is too large. Please choose a smaller one." });
    if (!(await aiOk())) return json(200, { results: [], message: "Our assistant has reached its limit for today. Please try again tomorrow or type what you are looking for." });
    const out = await S.identifyPhoto(m[1], m[2], cat);
    if (!out) return json(502, { error: "Photo search is busy right now. Please try again in a minute." });
    const ids = [...new Set(out.ids)].filter((id) => byId[id]).slice(0, 3);
    return json(200, { results: ids.map((id) => S.card(byId[id], "Looks similar to the product in your photo.")), message: ids.length ? out.message : "We could not match this photo to one of our products. You can search by name instead." });
  }

  // ===== everything below needs a logged-in customer =====
  if (action.startsWith("memory_") || action.startsWith("reminder_")) {
    const c = await me(event); if (!c) return json(401, { error: "Please log in to use shopping memory." });
    const m = await memRow(c);
    if (!m.ok) return json(200, { available: false, message: "Shopping memory is not set up yet." });

    if (action === "memory_get") return json(200, { available: true, enabled: !!(m.row && m.row.enabled), reminder_optin: !!(m.row && m.row.reminder_optin), prefs: m.row ? cleanPrefs(m.row.prefs, cat) : cleanPrefs({}, cat), consent_at: m.row && m.row.consent_at, categories: [...new Set(cat.map((p) => p.category))] });
    if (action === "memory_save") {
      if (b.enabled !== true) return json(400, { error: "Please tick the box to agree to shopping memory first." });
      const row = { customer_id: c.id, enabled: true, prefs: cleanPrefs(b.prefs, cat), reminder_optin: b.reminder_optin === true, consent_at: (m.row && m.row.consent_at) || new Date().toISOString(), updated_at: new Date().toISOString() };
      const r = await sb("/rest/v1/shopping_memory?on_conflict=customer_id", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: row });
      if (!r.ok) return dbError(r);
      if (!row.reminder_optin) await sb("/rest/v1/shopping_reminders?customer_id=eq." + c.id + "&sent_at=is.null", { method: "PATCH", body: { active: false } });
      return json(200, { saved: true, prefs: row.prefs, reminder_optin: row.reminder_optin });
    }
    if (action === "memory_disable") { // stops using the memory but keeps what was saved, so the customer can switch it on again
      const r = await sb("/rest/v1/shopping_memory?customer_id=eq." + c.id, { method: "PATCH", body: { enabled: false, reminder_optin: false, updated_at: new Date().toISOString() } });
      if (!r.ok) return dbError(r);
      await sb("/rest/v1/shopping_reminders?customer_id=eq." + c.id + "&sent_at=is.null", { method: "PATCH", body: { active: false } });
      return json(200, { disabled: true });
    }
    if (action === "memory_delete") {
      const r1 = await sb("/rest/v1/shopping_memory?customer_id=eq." + c.id, { method: "DELETE" }), r2 = await sb("/rest/v1/shopping_reminders?customer_id=eq." + c.id, { method: "DELETE" });
      if (!r1.ok) return dbError(r1); if (!r2.ok) return dbError(r2);
      return json(200, { deleted: true });
    }

    // reminders: only with marketing consent (reminder_optin)
    if (!(m.row && m.row.enabled && m.row.reminder_optin)) {
      if (action === "reminder_list") return json(200, { reminders: [], optin: false });
      return json(403, { error: "Please turn on shopping reminders (marketing consent) first." });
    }
    if (action === "reminder_list") { const r = await sb("/rest/v1/shopping_reminders?select=id,product_id,remind_on,sent_at&customer_id=eq." + c.id + "&active=eq.true&order=remind_on.asc&limit=20"); return json(200, { optin: true, reminders: S.rows(r).map((x) => ({ ...x, product_name: (byId[x.product_id] || {}).name || x.product_id })) }); }
    if (action === "reminder_add") {
      const pid = str(b.product_id, 64), days = Math.round(Number(b.days));
      if (!SLUG.test(pid) || !byId[pid]) return json(400, { error: "Product not found." });
      if (!(days >= 7 && days <= 90)) return json(400, { error: "Choose between 7 and 90 days." });
      const n = await sb("/rest/v1/shopping_reminders?select=id&customer_id=eq." + c.id + "&active=eq.true&sent_at=is.null");
      if (S.rows(n).length >= 5) return json(400, { error: "You can keep up to 5 reminders. Please cancel one first." });
      const on = new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
      const r = await sb("/rest/v1/shopping_reminders", { method: "POST", prefer: "return=representation", body: { customer_id: c.id, product_id: pid, remind_on: on } });
      if (!r.ok) return dbError(r);
      return json(201, { id: r.data && r.data[0] && r.data[0].id, remind_on: on, message: "We will email you on " + on + ". You can cancel any time." });
    }
    if (action === "reminder_cancel") {
      if (!UUID.test(String(b.id || ""))) return json(400, { error: "Reminder not found." });
      const r = await sb("/rest/v1/shopping_reminders?id=eq." + enc(b.id) + "&customer_id=eq." + c.id, { method: "PATCH", body: { active: false } });
      return r.ok ? json(200, { cancelled: true }) : dbError(r);
    }
  }
  return json(400, { error: "Unknown action." });
};
