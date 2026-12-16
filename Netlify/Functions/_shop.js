// Phase 10 helpers: verified catalogue, matching, ingredient facts, and the safe Gemini wrapper.
// Rule: every product, price, ingredient and sentence shown comes from the live catalogue (the database). The AI may only rephrase or
// translate those facts. Anything the AI returns is checked: unknown product ids are dropped and medical claims are replaced.
const { sb } = require("./_lib");
const ai = require("./_ai");

const cut = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
const rows = (r) => (r && r.ok && Array.isArray(r.data) ? r.data : []);
const asList = (v) => (Array.isArray(v) ? v : typeof v === "string" && v ? v.split(/[,;]/) : []).map((x) => cut(x, 80)).filter(Boolean);

// ---------- live catalogue ----------
async function loadCatalogue() {
  const [p, av] = await Promise.all([
    sb("/rest/v1/products?select=id,name,price,currency,description,ingredients,how_to,how_to_note,precautions,category:categories(name)&is_active=eq.true&order=name"),
    sb("/rest/v1/product_availability?select=product_id,variant_id,in_stock")
  ]);
  if (!p.ok || !Array.isArray(p.data)) return null;
  const flag = {}; for (const a of rows(av)) if (a.variant_id == null) flag[a.product_id] = a.in_stock;
  return p.data.map((x) => ({ id: x.id, name: cut(x.name, 120), price: Number(x.price), currency: x.currency || "PKR", category: cut(x.category && x.category.name, 80),
    description: cut(x.description, 700), ingredients: asList(x.ingredients), howTo: cut(x.how_to, 500), howToNote: cut(x.how_to_note, 300), precautions: cut(x.precautions, 500),
    inStock: x.id in flag ? !!flag[x.id] : null }));
}
const stockText = (p) => (p.inStock === false ? "Out of stock" : p.inStock === true ? "In stock" : "Availability to be confirmed");
// Fixed words in the customer's language (English, Urdu, Roman Urdu). Product facts themselves stay as saved in the catalogue.
const WORDS = {
  stockIn: { en: "In stock", ur: "اسٹاک میں موجود", roman: "Stock mein maujood" }, stockOut: { en: "Out of stock", ur: "اسٹاک ختم", roman: "Stock khatam" },
  stockTbc: { en: "Availability to be confirmed", ur: "دستیابی کی تصدیق باقی ہے", roman: "Dastiyabi ki tasdeeq baqi hai" },
  matches: { en: "Matches: ", ur: "مطابقت: ", roman: "Mutabiqat: " }, details: { en: "See the product page for full details.", ur: "مکمل تفصیل پروڈکٹ کے صفحے پر دیکھیں۔", roman: "Mukammal tafseel product ke page par dekhein." },
  none: { en: "We could not find a match. Try other words, or ask our team on WhatsApp.", ur: "کوئی مطابقت نہیں ملی۔ دوسرے الفاظ آزمائیں، یا واٹس ایپ پر ہماری ٹیم سے پوچھیں۔", roman: "Koi mutabiqat nahi mili. Doosre alfaaz aazmayein, ya WhatsApp par hamari team se poochein." },
  quizNone: { en: "No product matches those answers within your budget. Try a higher budget, or ask our team.", ur: "ان جوابات اور آپ کے بجٹ میں کوئی پروڈکٹ نہیں ملی۔ بجٹ بڑھا کر دیکھیں، یا ہماری ٹیم سے پوچھیں۔", roman: "In jawabat aur aap ke budget mein koi product nahi mili. Budget barha kar dekhein, ya hamari team se poochein." },
  photoNone: { en: "We could not match this photo to one of our products. You can search by name instead.", ur: "یہ تصویر ہماری کسی پروڈکٹ سے نہیں ملی۔ آپ نام سے تلاش کر سکتے ہیں۔", roman: "Ye tasveer hamari kisi product se nahi mili. Aap naam se talash kar sakte hain." },
  photoLike: { en: "Looks similar to the product in your photo.", ur: "یہ آپ کی تصویر والی پروڈکٹ سے ملتی جلتی ہے۔", roman: "Ye aap ki tasveer wali product se milti julti hai." }
};
const say = (k, lang) => (WORDS[k] && (WORDS[k][lang] || WORDS[k].en)) || k;
const stockLocal = (p, lang) => say(p.inStock === false ? "stockOut" : p.inStock === true ? "stockIn" : "stockTbc", lang);
const card = (p, reason, lang) => ({ id: p.id, name: p.name, price: p.price, currency: p.currency, category: p.category, stock: stockLocal(p, lang || "en"), out: p.inStock === false, reason: reason || "" });

// ---------- what customers can ask for (English, Roman Urdu, Urdu) ----------
const CONCERNS = {
  itching: { label: "Itchy skin", ur: "خارش والی جلد", ro: "Kharish wali jild", words: ["itch", "itchy", "itching", "kharish", "khujli", "kharesh", "خارش", "खुजली"] },
  dryness: { label: "Dry skin", ur: "خشک جلد", ro: "Khushk jild", words: ["dry", "dryness", "rough", "moistur", "khushki", "khushk", "خشک", "सूखी"] },
  scalp: { label: "Scalp and hair", ur: "کھوپڑی اور بال", ro: "Sar aur baal", words: ["scalp", "hair", "baal", "بال"] },
  bath: { label: "Bath and soaking", ur: "نہانا اور سوکنگ", ro: "Nahana aur soaking", words: ["bath", "soak", "tub", "nahana", "naha", "غسل", "نہا"] },
  face: { label: "Face, oily or acne-prone", ur: "چہرہ، تیل والی یا مہاسوں والی جلد", ro: "Chehra, oily ya muhasay wali jild", words: ["face", "facial", "oily", "acne", "pimple", "mask", "multani", "chehra", "چہرہ", "مہاس"] },
  navel: { label: "Navel care", ur: "ناف کی دیکھ بھال", ro: "Naaf ki dekh bhaal", words: ["navel", "naval", "naaf", "belly", "ناف"] },
  sensitive: { label: "Sensitive skin", ur: "حساس جلد", ro: "Hassas jild", words: ["sensitive", "gentle", "soft", "nazuk", "حساس"] }
};
const CONCERN_KEYS = Object.keys(CONCERNS);

function parseBudget(q) {
  const m = String(q || "").toLowerCase().match(/(?:under|below|less than|within|upto|up to|max|budget|kam|se kam)\D{0,8}(\d{3,6})|(\d{3,6})\s*(?:se kam|tak|or less|max|pkr|rs)/);
  const n = m && Number(m[1] || m[2]); return n && n >= 100 ? n : null;
}
function tagsFromText(q) {
  const t = " " + String(q || "").toLowerCase() + " ";
  return CONCERN_KEYS.filter((k) => CONCERNS[k].words.some((w) => t.includes(w)));
}
const sentences = (text) => String(text || "").split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);

// Scores one product against concern keys and free words. The reason is a real sentence from the product's own description.
function scoreProduct(p, tags, words) {
  const name = (p.name + " " + p.category).toLowerCase(), text = (p.description + " " + p.ingredients.join(" ") + " " + p.howTo).toLowerCase();
  let score = 0; const hit = [];
  for (const k of tags) {
    const ws = CONCERNS[k].words;
    if (ws.some((w) => name.includes(w.trim()))) { score += 4; hit.push(k); } else if (ws.some((w) => text.includes(w.trim()))) { score += 2; hit.push(k); }
  }
  for (const w of words || []) { if (name.includes(w)) score += 3; else if (text.includes(w)) score += 1; }
  return { score, hit };
}
function factReason(p, hit, words, lang) {
  if (lang && lang !== "en") return cut((hit.length ? say("matches", lang) + hit.map((k) => (lang === "ur" ? CONCERNS[k].ur : CONCERNS[k].ro)).join(lang === "ur" ? "، " : ", ") + ". " : "") + say("details", lang), 260);
  const keys = [...hit.flatMap((k) => CONCERNS[k].words.map((w) => w.trim())), ...(words || [])];
  const s = sentences(p.description).find((x) => keys.some((w) => w && x.toLowerCase().includes(w)));
  const lead = hit.length ? "Matches: " + hit.map((k) => CONCERNS[k].label.toLowerCase()).join(", ") + ". " : "";
  return cut(lead + (s ? "From the product description: " + s : p.category + "."), 260);
}

// ranks the catalogue. budget (PKR) is a hard limit; out-of-stock products are left out.
function rank(cat, { tags = [], words = [], budget = null, exclude = [], boostCats = [], limit = 4, lang = "en" } = {}) {
  const out = [];
  for (const p of cat) {
    if (p.inStock === false || exclude.includes(p.id) || (budget && p.price > budget)) continue;
    const { score, hit } = scoreProduct(p, tags, words);
    const boost = boostCats.includes(p.category) ? 1 : 0;
    if (score + boost > 0) out.push({ p, score: score + boost, reason: factReason(p, hit, words, lang) });
  }
  return out.sort((a, b) => b.score - a.score || a.p.price - b.p.price).slice(0, limit);
}

// ---------- ingredient facts: neutral, general descriptions only (not medical claims) ----------
const GLOSSARY = [
  ["coconut oil", "A plant oil pressed from coconut. Used in skincare as a moisturising oil."],
  ["almond", "Almond is a tree nut. Anyone with a nut allergy should speak to a doctor before using a product that contains it.", "Tree nut"],
  ["olive", "A plant oil from olives, used in skincare as a softening oil."],
  ["vitamin e", "An oil-soluble vitamin used in skincare products as an antioxidant ingredient."],
  ["dhamasa", "A traditional herbal ingredient used in South Asia. We do not have more verified detail, so please ask our team."],
  ["glycerin", "A common humectant: it attracts water to the surface of the skin."],
  ["castor oil", "A thick plant oil from castor seeds, used to add richness to oils."],
  ["seeds oil", "Listed on the label as seeds oil. The exact seeds are not detailed in our catalogue, so please ask our team."],
  ["ipa", "Listed as IPA on the label. We do not have the full name in our catalogue, so please ask our team before use if you are sensitive to alcohols."],
  ["neem", "Leaves of the neem tree, traditionally used in South Asian skincare preparations."],
  ["orange peel", "Dried citrus peel used in powders. People who react to citrus should check with a doctor first.", "Citrus"],
  ["rose water", "Water distilled from rose petals, used for a light scent and a fresh feel."],
  ["multani", "A natural clay (fuller's earth) traditionally used in South Asia in face masks to absorb surface oil."],
  ["talcum", "A fine mineral powder used to add slip and absorb moisture in powders."],
  ["colloidal oatmeal", "Very finely ground oats, commonly used in bath products for dry, sensitive skin.", "Oats"],
  ["aloe", "An extract from the aloe plant, used in skincare for a soothing, fresh feel."],
  ["panthenol", "A form of vitamin B5 used in skincare as a moisturising ingredient."],
  ["allantoin", "A skin-conditioning ingredient used in many moisturisers."],
  ["sodium pca", "A humectant found naturally in skin, used to hold moisture."]
];
const NOTE = "General information about the ingredient, not medical advice. Please speak to a doctor or dermatologist about your skin condition.";
function ingredientInfo(name) {
  const n = String(name).toLowerCase(), g = GLOSSARY.find((x) => n.includes(x[0]));
  return { name, about: g ? g[1] : "We do not have a verified description for this ingredient yet. Please ask our team.", allergen: g && g[2] ? g[2] : null };
}
function ingredientMap(cat) {
  const m = new Map();
  for (const p of cat) for (const i of p.ingredients) { const k = i.toLowerCase(); if (!m.has(k)) m.set(k, { ...ingredientInfo(i), products: [] }); m.get(k).products.push({ id: p.id, name: p.name }); }
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// ---------- the AI, used carefully ----------
const SYS = "You rewrite product facts for a skincare store. Use ONLY the facts given. Never invent ingredients, prices, results or medical benefits. Never say a product cures, treats, heals or guarantees anything. Never give medical advice. Reply with JSON only.";
function extractJson(t) { const m = String(t || "").match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : null; } catch (e) { return null; } }
// medical-claim words in Urdu / Roman Urdu (the English filter lives in _ai.js)
const URDU_CLAIM = /علاج|شفا|مکمل ٹھیک|ٹھیک ہو جا|\b(ilaj|ilaaj|shifa|shafa|theek ho ja|pakka theek|guarantee)/i;
const unsafe = (t) => ai.BAD_CLAIM.test(t) || URDU_CLAIM.test(t);
const LANGS = { en: "English", ur: "Urdu (Arabic script)", roman: "Roman Urdu (Urdu in English letters)" };

// rewrites the factual reasons in a friendlier way / in the customer's language. Returns {id: text}. Falls back to the original facts.
async function friendlyReasons(items, lang, goal, byId) {
  if (!ai.configured() || !items.length) return null;
  const facts = items.map((i) => { const p = (byId && byId[i.id]) || {}; return { id: i.id, name: i.name, price: i.price, type: i.category, description: cut(p.description, 320), ingredients: (p.ingredients || []).slice(0, 8) }; });
  const prompt = "Language: " + (LANGS[lang] || LANGS.en) + ". Customer goal: " + cut(goal, 200) + ".\nFor each product write one short, friendly reason (max 30 words) using only its facts. JSON: {\"reasons\":{\"<id>\":\"...\"}}\nPRODUCTS:\n" + JSON.stringify(facts);
  const g = await ai.generate(SYS, [{ role: "user", text: prompt }]);
  if (g.error) return null;
  const j = extractJson(g.text), out = {};
  if (j && j.reasons && typeof j.reasons === "object") for (const i of items) { const t = cut(j.reasons[i.id], 300); if (t && !unsafe(t)) out[i.id] = t; }
  return Object.keys(out).length ? out : null;
}
// free-text summary (comparison, gift note, insights). Returns text or null.
async function summarise(prompt) {
  if (!ai.configured()) return null;
  const g = await ai.generate(SYS.replace("JSON only", "plain text, under 90 words"), [{ role: "user", text: cut(prompt, 6000) }]);
  return g.error || unsafe(g.text) ? null : cut(g.text, 900);
}

// photo search with Gemini vision
async function identifyPhoto(mime, b64, cat) {
  const list = cat.map((p) => ({ id: p.id, name: p.name, category: p.category, description: cut(p.description, 160) }));
  const text = "PRODUCTS:\n" + JSON.stringify(list) + "\n\nThe customer uploaded a photo to find one of our products. Look at the bottle, label text and colours. If it clearly shows one of our products return it first; otherwise return our closest products of the same type and say it is not one of ours. If the photo shows skin or a body part, say nothing about the skin and return no results. JSON only: {\"matches\":[\"<id>\"],\"message\":\"one short sentence\"}";
  for (const model of ai.models()) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const res = await fetch(ai.api() + "/models/" + encodeURIComponent(model) + ":generateContent", { method: "POST", signal: ctl.signal, headers: { "x-goog-api-key": ai.key(), "content-type": "application/json" },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: SYS }] }, contents: [{ role: "user", parts: [{ inline_data: { mime_type: mime, data: b64 } }, { text }] }], generationConfig: { temperature: 0.1, maxOutputTokens: 300 } }) });
      if (res.status === 404) continue;
      if (!res.ok) return null;
      const d = await res.json(), t = ((((d.candidates || [])[0] || {}).content || {}).parts || []).map((p) => p.text || "").join("");
      const j = extractJson(t); return j && Array.isArray(j.matches) ? { ids: j.matches.map(String), message: cut(j.message, 240) } : null;
    } catch (e) { return null; } finally { clearTimeout(timer); }
  }
  return null;
}

// ---------- email (Brevo, the same settings as order emails) ----------
async function sendMail(to, name, subject, html, headers) {
  if (!process.env.BREVO_API_KEY || !process.env.MAIL_FROM) return { ok: false, detail: "mail not set up" };
  try {
    const res = await fetch((process.env.BREVO_URL || "https://api.brevo.com") + "/v3/smtp/email", { method: "POST", headers: { "api-key": process.env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sender: { name: process.env.MAIL_FROM_NAME || "PSORI CURE", email: process.env.MAIL_FROM }, to: [{ email: to, name: name || undefined }], subject, htmlContent: html, ...(headers ? { headers } : {}) }) });
    return { ok: res.ok, detail: res.ok ? null : "HTTP " + res.status };
  } catch (e) { return { ok: false, detail: e.message }; }
}

module.exports = { unsafe, cut, rows, loadCatalogue, stockText, say, card, CONCERNS, CONCERN_KEYS, parseBudget, tagsFromText, rank, ingredientInfo, ingredientMap, NOTE, friendlyReasons, summarise, identifyPhoto, sendMail, extractJson };
