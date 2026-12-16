// Admin only (any staff role). GET  -> customer feedback analysis (reviews: ratings, themes, optional AI summary).
// POST { action:"summarize", chat_id } -> a short summary of a support chat (saved on the chat so it is not rewritten each time).
const { json, sb, enc, str, UUID, getStaff, allowed, tooMany } = require("./_lib");
const ai = require("./_ai");
const S = require("./_shop");

const POS = ["good", "great", "love", "loved", "works", "helped", "soft", "soothing", "nice", "best", "excellent", "happy", "smooth", "fresh", "recommend", "amazing", "acha", "behtareen"];
const NEG = ["bad", "worse", "irritat", "burn", "smell", "late", "delay", "broken", "leak", "expensive", "rash", "allerg", "sticky", "greasy", "slow", "wrong", "damaged", "mehnga", "bura"];
const THEMES = { "Delivery and packaging": ["deliver", "late", "delay", "packag", "leak", "broken", "damaged", "courier"], "Price": ["price", "expensive", "costly", "cheap", "mehnga", "value"], "Smell and texture": ["smell", "scent", "sticky", "greasy", "texture", "thick"], "Skin feel": ["soft", "dry", "itch", "moistur", "smooth", "irritat", "burn"], "Customer service": ["support", "service", "reply", "whatsapp", "helpful", "team"] };
const hasAny = (t, ws) => ws.some((w) => t.includes(w));

function analyse(reviews, nameOf) {
  const per = {}, dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, themes = {}; let sum = 0;
  for (const r of reviews) {
    const t = (String(r.title || "") + " " + String(r.body || "")).toLowerCase(), star = Math.max(1, Math.min(5, Number(r.rating) || 0)); dist[star]++; sum += star;
    const p = (per[r.product_id] = per[r.product_id] || { n: 0, sum: 0 }); p.n++; p.sum += star;
    for (const [k, ws] of Object.entries(THEMES)) if (hasAny(t, ws)) { const th = (themes[k] = themes[k] || { mentions: 0, positive: 0, negative: 0 }); th.mentions++; if (hasAny(t, POS) && star >= 4) th.positive++; if (hasAny(t, NEG) || star <= 2) th.negative++; }
  }
  return { total: reviews.length, average: reviews.length ? Math.round((sum / reviews.length) * 10) / 10 : null, distribution: dist,
    products: Object.entries(per).map(([id, v]) => ({ product_id: id, name: nameOf(id), reviews: v.n, average: Math.round((v.sum / v.n) * 10) / 10 })).sort((a, z) => z.reviews - a.reviews),
    themes: Object.entries(themes).map(([theme, v]) => ({ theme, ...v })).sort((a, z) => z.mentions - a.mentions),
    attention: reviews.filter((r) => Number(r.rating) <= 2).slice(0, 5).map((r) => ({ product: nameOf(r.product_id), rating: r.rating, text: S.cut(r.title + ": " + r.body, 220) })) };
}

exports.handler = async (event) => {
  const st = await getStaff(event); if (st.error) return st.error;
  if (event.httpMethod === "GET") {
    const [r, cat] = await Promise.all([sb("/rest/v1/reviews?select=product_id,rating,title,body,status&status=in.(approved,pending)&order=created_at.desc&limit=300"), S.loadCatalogue()]);
    if (!r.ok) return json(200, { tables_ready: false, message: "Reviews are not available yet." });
    const names = Object.fromEntries((cat || []).map((p) => [p.id, p.name])), a = analyse(S.rows(r), (id) => names[id] || id);
    let ai_summary = null;
    if (a.total >= 3 && ai.configured() && (await allowed({ headers: { "x-nf-client-connection-ip": "admin-" + st.user.id } }, "aiinsight", 10, 3600)))
      ai_summary = await S.summarise("Summarise what customers say in these reviews for the shop owner: main praise, main complaints, one suggestion. Use only these reviews:\n" + JSON.stringify(S.rows(r).slice(0, 60).map((x) => ({ product: names[x.product_id], rating: x.rating, text: S.cut(x.title + ". " + x.body, 240) }))));
    return json(200, { tables_ready: true, ...a, ai_summary });
  }
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  let b = null; try { b = JSON.parse(event.body || "{}"); } catch (e) {}
  if (!b || b.action !== "summarize" || !UUID.test(String(b.chat_id || ""))) return json(400, { error: "Unknown action." });
  const c = (S.rows(await sb("/rest/v1/ai_chats?select=id,status,contact_name,handover_note,summary&id=eq." + enc(b.chat_id))))[0];
  if (!c) return json(404, { error: "Chat not found." });
  if (c.summary && b.refresh !== true) return json(200, { summary: c.summary, cached: true });
  const msgs = S.rows(await sb("/rest/v1/ai_chat_messages?select=sender,body&chat_id=eq." + enc(c.id) + "&order=id.asc&limit=60"));
  const cust = msgs.filter((m) => m.sender === "customer"), team = msgs.filter((m) => m.sender === "human");
  let text = null;
  if (ai.configured() && msgs.length && (await allowed({ headers: { "x-nf-client-connection-ip": "admin-" + st.user.id } }, "aisummary", 30, 3600)))
    text = await S.summarise("Summarise this support chat for a team member in 3 short lines: what the customer wants, what has been answered, what is still open. Use only the chat. Never add medical advice.\n" + msgs.map((m) => m.sender + ": " + S.cut(m.body, 300)).join("\n"));
  if (!text) text = "Customer messages: " + cust.length + ". Team replies: " + team.length + ". " + (cust.length ? "Latest customer message: " + S.cut(cust[cust.length - 1].body, 200) : "No customer messages yet.") + (c.status === "closed" ? " Chat is closed." : team.length ? "" : " Waiting for a team reply.");
  await sb("/rest/v1/ai_chats?id=eq." + enc(c.id), { method: "PATCH", body: { summary: text, summary_at: new Date().toISOString() } });
  return json(200, { summary: text, ai: ai.configured() });
};
