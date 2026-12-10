// AI product search.
// GET  -> { ai: true|false }  (is the AI key set up?)
// POST { query: "something for an itchy scalp" }          -> matching products from the database
// POST { image: "data:image/jpeg;base64,..." }             -> which of our products is in the photo
// Without an AI key, text search still works with a built-in keyword search. Photo search needs the key.
// Uses Anthropic's Claude API: set ANTHROPIC_API_KEY in Netlify (and optionally AI_MODEL).
const { json, sb, str, dbError, allowed, tooMany } = require("./_lib");
const aiKey = () => String(process.env.ANTHROPIC_API_KEY || "").trim();
const MODEL = () => String(process.env.AI_MODEL || "claude-haiku-5-5").trim();

async function loadProducts() {
  const [p, av] = await Promise.all([
    sb("/rest/v1/products?select=id,name,price,description,ingredients,how_to,precautions,visual_description,category:categories(name)&is_active=eq.true&order=name"),
    sb("/rest/v1/product_availability?select=product_id,variant_id,in_stock")
  ]);
  if (!p.ok) return { error: p };
  const stock = {};
  if (av.ok) for (const a of av.data) if (a.variant_id == null) stock[a.product_id] = a.in_stock;
  return { list: p.data.map(x => ({ ...x, category: x.category && x.category.name, price: Number(x.price), inStock: x.id in stock ? stock[x.id] : null })) };
}

// ---- built-in search (no AI key needed): English + common Urdu/Roman Urdu words
const SYN = {
  itch: ["itch", "itchy", "itching", "kharish", "khujli", "kharesh", "خارش"], scalp: ["scalp", "hair", "baal", "sar", "بال"],
  bath: ["bath", "soak", "soaking", "nahana", "tub", "water"], dry: ["dry", "dryness", "rough", "khushki", "خشکی", "moistur"],
  mask: ["mask", "face", "oily", "acne", "multani", "mitti", "clay", "mud", "chehra"], navel: ["navel", "naval", "naaf", "belly"],
  oil: ["oil", "tel", "تیل"], body: ["body", "skin", "jild"], sensitive: ["sensitive", "gentle", "soft"]
};
function keywordSearch(query, products) {
  const q = query.toLowerCase();
  const max = (q.match(/(?:under|below|less than|kam|se kam|within|upto|up to)\D{0,6}(\d{3,6})|(\d{3,6})\s*(?:se kam|tak|or less|max)/) || []).slice(1).find(Boolean);
  const words = q.split(/[^a-z0-9؀-ۿ]+/).filter(w => w.length > 2);
  const groups = Object.values(SYN).filter(g => g.some(s => q.includes(s)));
  const scored = products.map(p => {
    const name = (p.name + " " + p.category).toLowerCase();
    const text = [p.description, (p.ingredients || []).join(" "), p.how_to].join(" ").toLowerCase();
    let score = 0;
    for (const w of words) { if (name.includes(w)) score += 3; else if (text.includes(w)) score += 1; }
    for (const g of groups) { if (g.some(s => name.includes(s))) score += 4; else if (g.some(s => text.includes(s))) score += 2; }
    if (max && p.price > Number(max)) score = 0;
    else if (max && !words.some(w => !/^\d+$/.test(w) && !/under|below|less|than|within|upto|kam|tak/.test(w))) score = Math.max(score, 1);
    return { p, score };
  }).filter(x => x.score > 0).sort((a, b) => b.score - a.score);
  return scored.map(x => ({ id: x.p.id, reason: "Matches your search" + (max ? " and is within PKR " + max : "") + "." }));
}

// ---- Claude
const RULES = `You are the shopping assistant of PSORI CURE, a skincare brand for psoriasis-prone skin in Pakistan.
Rules:
- Only recommend products from the PRODUCT LIST below, using their exact "id". Never invent products, prices, ingredients or results.
- These products are skincare, not medicine. Do not diagnose, and do not say a product treats, heals or cures any condition. Do not give dosage or medical advice.
- If someone mentions bleeding, infection, fever, pain, a fast-spreading rash or a child/baby, gently suggest seeing a doctor or dermatologist.
- Prefer products that are not out of stock ("inStock": false means out of stock).
- Keep each reason short (under 25 words), friendly and factual, based only on the product's own description. Answer in the same language as the customer (English, Urdu or Roman Urdu).
- Reply with JSON only, exactly: {"results":[{"id":"...","reason":"..."}],"message":"one short sentence"}. Use an empty results list if nothing fits.`;

async function askClaude(content) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": aiKey(), "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL(), max_tokens: 700, system: RULES, messages: [{ role: "user", content }] })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { console.error("AI error:", res.status, data && data.error && data.error.type); return null; }
  const text = (data.content || []).filter(c => c.type === "text").map(c => c.text).join("");
  const m = text.match(/\{[\s\S]*\}/);
  try { return m ? JSON.parse(m[0]) : null; } catch (e) { return null; }
}
const catalogue = (list) => "PRODUCT LIST:\n" + JSON.stringify(list.map(p => ({ id: p.id, name: p.name, category: p.category, price: p.price, inStock: p.inStock,
  description: p.description, ingredients: p.ingredients, looks_like: p.visual_description || undefined })));
const clean = (out, list) => {
  const ids = new Set(list.map(p => p.id)), seen = new Set();
  const results = (Array.isArray(out && out.results) ? out.results : [])
    .filter(r => r && ids.has(r.id) && !seen.has(r.id) && seen.add(r.id)).slice(0, 4)
    .map(r => ({ id: r.id, reason: str(r.reason, 200) }));
  return { results, message: str(out && out.message, 300) };
};

exports.handler = async (event) => {
  if (event.httpMethod === "GET") return json(200, { ai: !!aiKey() });
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  // photos are larger than ordinary requests, so this endpoint allows up to about 3 MB
  let body = null;
  const raw = event.isBase64Encoded && event.body ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
  if (raw && raw.length <= 3000000) { try { body = JSON.parse(raw); } catch (e) { body = null; } }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json(400, { error: "Please type what you are looking for, or choose a photo." });

  const isPhoto = typeof body.image === "string" && body.image.length > 0;
  if (!(await allowed(event, isPhoto ? "ai-photo" : "ai-search", isPhoto ? 10 : 30, 600))) return tooMany();
  let m = null;
  if (isPhoto) { // check the photo before doing any work
    if (!aiKey()) return json(503, { error: "Photo search is not switched on yet. Please type what you are looking for, or ask us on WhatsApp." });
    m = body.image.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!m) return json(400, { error: "Please choose a JPG, PNG or WebP photo." });
    if (m[2].length > 2800000) return json(400, { error: "This photo is too large. Please choose a smaller one." });
  } else if (str(body.query, 300).length < 2) return json(400, { error: "Please type what you are looking for." });
  const loaded = await loadProducts();
  if (loaded.error) return dbError(loaded.error);
  const list = loaded.list;

  if (isPhoto) {
    const out = await askClaude([
      { type: "image", source: { type: "base64", media_type: m[1], data: m[2] } },
      { type: "text", text: catalogue(list) + "\n\nThe customer uploaded this photo to find a product. Look at the bottle, label text and colours and match them with \"looks_like\" and the names. If it clearly shows one of our products, return it first. If it shows a different product, return our closest products of the same type and say it is not one of ours. If the photo shows skin or a body part, do not comment on the skin at all: return no results and say that we cannot assess skin from photos and a dermatologist can help." }
    ]);
    if (!out) return json(502, { error: "Photo search is busy right now. Please try again in a minute." });
    return json(200, { mode: "ai", ...clean(out, list) });
  }

  const query = str(body.query, 300);
  if (aiKey()) {
    const out = await askClaude([{ type: "text", text: catalogue(list) + "\n\nCUSTOMER SEARCH: " + query }]);
    if (out) return json(200, { mode: "ai", ...clean(out, list) });
  }
  const results = keywordSearch(query, list).slice(0, 4);
  return json(200, { mode: "keyword", results, message: results.length ? "" : "We could not find a match. Try other words, or ask us on WhatsApp." });
};
