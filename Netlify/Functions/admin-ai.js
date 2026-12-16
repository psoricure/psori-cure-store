// Owners and managers only. The AI admin assistant. POST { action, ... }
//   report {period}  compare_products {ids[]}  forecast  chat_summaries
//   generate {kind: seo_title|meta_description|product_description|social_caption|marketing_idea, product_id?, tone?, language?, notes?}  -> saved as a DRAFT
//   drafts {status?}  decide {id, decision: approve|reject}  apply {id}  (only an approved product description can be applied, and only by a person)
// The AI sees only numbers worked out from the database and the product catalogue. It never publishes anything: a person approves every draft.
const { json, sb, enc, str, UUID, SLUG, readBody, getStaff, allowed, tooMany, log, dbError } = require("./_lib");
const ai = require("./_ai");
const S = require("./_shop");
const B = require("./_biz");

const KINDS = {
  seo_title: { label: "SEO titles", ask: "Write 3 different SEO page titles, each at most 60 characters. One per line, no numbering, no quotes.", max: 60 },
  meta_description: { label: "Meta descriptions", ask: "Write 3 different meta descriptions, each between 120 and 155 characters. One per line, no numbering, no quotes.", max: 155 },
  product_description: { label: "Product description draft", ask: "Write one product description of 70 to 110 words in 2 short paragraphs. Describe only what the facts say.", max: 1200 },
  social_caption: { label: "Social media captions", ask: "Write 3 short social media captions (each under 220 characters) with 2 to 3 relevant hashtags each. One per line, separated by a blank line.", max: 900 },
  marketing_idea: { label: "Marketing ideas", ask: "Give 5 practical marketing ideas for a small skincare shop (each 1 or 2 sentences). One per line, numbered.", max: 1500 }
};
const LANGS = { en: "English", ur: "Urdu (Arabic script)", roman: "Roman Urdu" };
const SYS = `You are the business assistant of PSORI CURE, a small Pakistani skincare brand for skin prone to dryness and itching.
Use ONLY the data given. Never invent numbers, customers, reviews, test results or product facts. If something is not in the data, say it is not available.
Our products are skincare, not medicine. Never say or imply that a product cures, treats, heals, clears or improves psoriasis or any condition, never claim clinical proof or guaranteed results, and never write before/after results or invented testimonials.
Do not give medical advice. Be clear, practical and brief. Your text is a DRAFT for a human to review.`;

async function gen(prompt, lang) {
  const g = await ai.generate(SYS, [{ role: "user", text: "Write in " + (LANGS[lang] || LANGS.en) + ".\n" + prompt }]);
  return g.error ? { error: g.error } : { text: g.text };
}
const rows = S.rows;

// plain-words fallbacks when no AI key is set: still correct, just less fluent
function reportText(period, k, prods, canc) {
  const top = prods[0];
  return `${period[0].toUpperCase() + period.slice(1)} summary: ${k.orders} orders, ${k.sales} counted as sales, revenue PKR ${k.revenue.toLocaleString("en-US")} (average order PKR ${k.avg_order.toLocaleString("en-US")}). ` +
    `${k.completed} delivered, ${k.pending} waiting to be processed, ${k.in_delivery} on the way. ${k.cancelled + k.returned} cancelled or returned (${canc.rate}% of orders). ` + (top ? `Best seller by revenue: ${top.name} (PKR ${top.revenue.toLocaleString("en-US")}, ${top.units} units).` : "No product sales in this period.");
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  const st = await getStaff(event); if (st.error) return st.error;
  if (!["owner", "manager"].includes(st.role)) return json(403, { error: "Only owners and managers can use the AI admin assistant." });
  const b = readBody(event); if (!b) return json(400, { error: "Invalid request." });
  const action = str(b.action, 20), lang = LANGS[b.language] ? b.language : "en", who = st.user.email || st.user.id;
  const useAi = async () => ai.configured() && (await allowed({ headers: { "x-nf-client-connection-ip": "all-visitors" } }, "aiday", Math.max(20, Number(process.env.AI_DAILY_LIMIT) || 400), 86400));
  if (!(await allowed(event, "aiadmin", 40, 3600))) return tooMany();
  const dayStart = (n) => B.pkDay0(B.pkDate(Date.now() - (n - 1) * 86400000));

  if (action === "report") {
    const period = ["daily", "weekly", "monthly"].includes(b.period) ? b.period : "weekly", n = { daily: 1, weekly: 7, monthly: 30 }[period];
    const [cur, prev] = [await B.fetchOrders(dayStart(n)), await B.fetchOrders(dayStart(n * 2))];
    if (!cur || !prev) return json(503, { error: "Orders are not available right now." });
    const before = prev.filter((o) => Date.parse(o.created_at) < Date.parse(dayStart(n))), k = B.kpis(cur), kp = B.kpis(before), pr = B.products(cur), canc = await B.cancellations(cur);
    const data = { period, current: k, previous: kp, revenue_change_pct: kp.revenue ? Math.round(((k.revenue - kp.revenue) / kp.revenue) * 1000) / 10 : null, top_products: pr.slice(0, 5), cancellations: { rate: canc.rate, reasons: canc.reasons } };
    let text = null; if (await useAi()) { const o = await gen("Write a short business report for the shop owner (under 160 words): headline, what went well, what needs attention, one suggestion. Use only this data (PKR):\n" + JSON.stringify(data), lang); text = o.text && !B.claim(o.text) ? S.cut(o.text, 1800) : null; }
    return json(200, { data, text: text || reportText(period, k, pr, canc), ai: !!text });
  }
  if (action === "compare_products") {
    const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map(String))].filter((x) => SLUG.test(x)).slice(0, 4); if (ids.length < 2) return json(400, { error: "Please choose two to four products." });
    const orders = await B.fetchOrders(dayStart(90)); if (!orders) return json(503, { error: "Orders are not available right now." });
    const pr = B.products(orders), cat = (await S.loadCatalogue()) || [], list = ids.map((id) => { const p = cat.find((x) => x.id === id), r = pr.find((x) => x.product_id === id) || {}; return p ? { id, name: p.name, price: p.price, units_90d: r.units || 0, revenue_90d: r.revenue || 0, share_pct: r.share || 0 } : null; }).filter(Boolean);
    if (list.length < 2) return json(400, { error: "Products not found." });
    let text = null; if (await useAi()) { const o = await gen("Compare these products' sales performance for the owner in under 110 words. Use only this data (last 90 days, PKR):\n" + JSON.stringify(list), lang); text = o.text && !B.claim(o.text) ? S.cut(o.text, 1200) : null; }
    const best = [...list].sort((a, z) => z.revenue_90d - a.revenue_90d)[0];
    return json(200, { products: list, text: text || `Over the last 90 days ${best.name} earned the most (PKR ${best.revenue_90d.toLocaleString("en-US")}, ${best.units_90d} units).`, ai: !!text });
  }
  if (action === "forecast") {
    const orders = await B.fetchOrders(dayStart(30)); if (!orders) return json(503, { error: "Orders are not available right now." });
    const inv = await B.inventory(orders), need = inv.filter((x) => x.suggested_reorder > 0 || x.status === "low" || x.status === "out");
    let text = null; if (await useAi()) { const o = await gen("Give stock replenishment advice in under 120 words, product by product. The numbers are a simple forecast (last 30 days' sales speed, 30 days of cover plus 20% buffer); say that they are estimates. Use only this data:\n" + JSON.stringify(inv), lang); text = o.text && !B.claim(o.text) ? S.cut(o.text, 1400) : null; }
    return json(200, { inventory: inv, needs_attention: need.length, text: text || (need.length ? need.map((x) => `${x.name}: ${x.quantity == null ? "stock not entered" : x.quantity + " left"}${x.suggested_reorder ? ", suggested reorder about " + x.suggested_reorder : ""}.`).join(" ") : "No product needs restocking right now, based on the last 30 days."), ai: !!text, note: "Forecasts are estimates from the last 30 days of sales." });
  }
  if (action === "chat_summaries") {
    const chats = rows(await sb("/rest/v1/ai_chats?select=id,status,contact_name,summary,updated_at&order=updated_at.desc&limit=8")), out = []; let made = 0;
    for (const c of chats) {
      let sum = c.summary;
      if (!sum && made < 4) {
        const m = rows(await sb("/rest/v1/ai_chat_messages?select=sender,body&chat_id=eq." + enc(c.id) + "&order=id.asc&limit=40")); made++;
        if (m.length && await useAi()) sum = await S.summarise("Summarise this support chat in 2 short lines: what the customer wants and what is still open. Use only the chat.\n" + m.map((x) => x.sender + ": " + S.cut(x.body, 250)).join("\n"));
        if (!sum && m.length) { const last = m.filter((x) => x.sender === "customer").pop(); sum = "Customer messages: " + m.filter((x) => x.sender === "customer").length + ". " + (last ? "Latest: " + S.cut(last.body, 160) : ""); }
        if (sum) await sb("/rest/v1/ai_chats?id=eq." + enc(c.id), { method: "PATCH", body: { summary: sum, summary_at: new Date().toISOString() } });
      }
      out.push({ id: c.id, name: c.contact_name || "Visitor", status: c.status, summary: sum || "No messages yet.", updated_at: c.updated_at });
    }
    return json(200, { chats: out });
  }
  if (action === "generate") {
    const kind = KINDS[b.kind] ? b.kind : null; if (!kind) return json(400, { error: "Unknown content type." });
    if (!ai.configured()) return json(503, { error: "The AI is not switched on yet (GEMINI_API_KEY is missing). Reports and forecasts still work without it." });
    if (!(await useAi())) return json(429, { error: "The AI daily limit has been reached. Please try again tomorrow." });
    const cat = (await S.loadCatalogue()) || [], p = b.product_id ? cat.find((x) => x.id === str(b.product_id, 64)) : null;
    if (kind !== "marketing_idea" && !p) return json(400, { error: "Please choose a product." });
    const facts = p ? { name: p.name, price_pkr: p.price, type: p.category, description: p.description, ingredients: p.ingredients, how_to: p.howTo, precautions: p.precautions } : { products: cat.map((x) => ({ name: x.name, type: x.category, price_pkr: x.price })) };
    const o = await gen(KINDS[kind].ask + (b.tone ? " Tone: " + str(b.tone, 40) + "." : "") + (b.notes ? " Extra note from the owner: " + str(b.notes, 300) + "." : "") + "\nFACTS:\n" + JSON.stringify(facts), lang);
    if (o.error) return json(502, { error: "The AI is busy right now. Please try again in a minute." });
    let text = String(o.text).trim();
    if (B.claim(text)) return json(422, { error: "The AI wrote a medical or guarantee-style claim, so the draft was discarded. Please try again with a different tone." });
    if (kind === "seo_title" || kind === "meta_description") text = text.split("\n").map((l) => l.replace(/^[\s\-*\d.)]+/, "").trim()).filter((l) => l && l.length <= KINDS[kind].max).slice(0, 3).join("\n");
    if (!text) return json(422, { error: "The AI draft did not meet the length rules. Please try again." });
    const d = await sb("/rest/v1/admin_drafts", { method: "POST", prefer: "return=representation", body: { kind, product_id: p ? p.id : null, title: KINDS[kind].label + (p ? ": " + p.name : ""), body: text.slice(0, 4000), language: lang, created_by: who } });
    if (!d.ok) return dbError(d);
    await log(st.user.id, st.role, "ai.draft", "draft", d.data[0].id, { kind });
    return json(201, { draft: d.data[0], message: "Draft saved. It is NOT published: please review and approve it." });
  }
  if (action === "drafts") {
    const sf = ["draft", "approved", "rejected", "applied"].includes(b.status) ? "&status=eq." + b.status : "";
    const r = await sb("/rest/v1/admin_drafts?select=*" + sf + "&order=created_at.desc&limit=60");
    return r.ok ? json(200, { drafts: r.data }) : json(200, { drafts: [], tables_ready: false, message: "Run phase11-admin-marketing.sql in Supabase first." });
  }
  if (action === "decide" || action === "apply") {
    if (!UUID.test(String(b.id || ""))) return json(400, { error: "Draft not found." });
    const d = rows(await sb("/rest/v1/admin_drafts?select=*&id=eq." + enc(b.id)))[0]; if (!d) return json(404, { error: "Draft not found." });
    if (action === "decide") {
      if (!["approve", "reject"].includes(b.decision)) return json(400, { error: "Choose approve or reject." });
      if (d.status === "applied") return json(400, { error: "This draft was already applied." });
      const r = await sb("/rest/v1/admin_drafts?id=eq." + enc(d.id), { method: "PATCH", prefer: "return=representation", body: { status: b.decision === "approve" ? "approved" : "rejected", decided_by: who, decided_at: new Date().toISOString() } });
      if (!r.ok) return dbError(r); await log(st.user.id, st.role, "ai.draft." + b.decision, "draft", d.id, {}); return json(200, r.data[0]);
    }
    if (d.kind !== "product_description" || !d.product_id) return json(400, { error: "Only an approved product description can be applied to the shop. Other drafts are for you to copy and use." });
    if (d.status !== "approved") return json(400, { error: "Please approve the draft first. Nothing is published without approval." });
    const r = await sb("/rest/v1/products?id=eq." + enc(d.product_id), { method: "PATCH", prefer: "return=representation", body: { description: String(d.body).slice(0, 5000) } });
    if (!r.ok) return dbError(r); if (!r.data || !r.data.length) return json(404, { error: "Product not found." });
    await sb("/rest/v1/admin_drafts?id=eq." + enc(d.id), { method: "PATCH", body: { status: "applied", decided_by: who, decided_at: new Date().toISOString() } });
    await log(st.user.id, st.role, "ai.draft.apply", "product", d.product_id, { draft: d.id });
    return json(200, { applied: true, message: "The product description is now live." });
  }
  return json(400, { error: "Unknown action." });
};
