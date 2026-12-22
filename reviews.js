// GET /api/reviews?product=naval-oil  -> approved reviews (all products if none given)
// POST { product_id, rating, title, body } -> logged-in customers only; saved as "pending" until staff approve it
const { json, sb, rpc, enc, readBody, str, dbError, allowed, tooMany, getUser, getCustomer, SLUG } = require("./_lib");

// Public name: first name and last initial only ("Ali K.")
const shortName = (n) => { const p = String(n || "").trim().split(/\s+/).filter(Boolean); return p.length ? p[0] + (p[1] ? " " + p[1][0].toUpperCase() + "." : "") : "Customer"; };

// A review can carry up to 2 small photos, sent as JPEG data (the browser shrinks them first). Anything else is dropped.
const PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const okPhotos = (v) => (Array.isArray(v) ? v : []).filter((x) => typeof x === "string" && x.length < 110000 && PHOTO.test(x)).slice(0, 2);

exports.handler = async (event) => {
  if (event.httpMethod === "GET") {
    const q = event.queryStringParameters || {};
    const pid = q.product && SLUG.test(q.product) ? q.product : null;
    const where = "&status=eq.approved" + (pid ? "&product_id=eq." + enc(pid) : "") + "&order=created_at.desc&limit=" + (pid ? 50 : 12);
    const cols = "id,product_id,rating,title,body,verified_purchase,created_at,customer:customers(full_name)";
    // customer_id lets a customer who chose "hide my name" appear as "Verified customer"; if that is not available the list still works.
    let r = await sb("/rest/v1/reviews?select=" + cols + ",customer_id,photos" + where);
    if (!r.ok) r = await sb("/rest/v1/reviews?select=" + cols + ",customer_id" + where);
    if (!r.ok) r = await sb("/rest/v1/reviews?select=" + cols + where);
    if (!r.ok) return dbError(r);
    const hidden = new Set();
    const ids = [...new Set(r.data.map(x => x.customer_id).filter(v => v && /^[0-9a-f-]+$/i.test(String(v))))];
    if (ids.length) {
      const p = await sb("/rest/v1/customer_preferences?select=customer_id&anonymous_reviews=eq.true&customer_id=in.(" + ids.join(",") + ")");
      if (p.ok && Array.isArray(p.data)) p.data.forEach(x => hidden.add(String(x.customer_id)));
    }
    const list = r.data.map(x => ({ id: x.id, product_id: x.product_id, rating: x.rating, title: x.title, body: x.body,
      verified_purchase: x.verified_purchase, created_at: x.created_at, photos: okPhotos(x.photos),
      name: hidden.has(String(x.customer_id)) ? "Verified customer" : shortName(x.customer && x.customer.full_name) }));
    return json(200, list, { "Cache-Control": "public, max-age=60" });
  }
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });

  const user = await getUser(event);
  if (!user) return json(401, { error: "Please log in to write a review." });
  const me = await getCustomer(user);
  if (!me) return json(400, { error: "Please complete your profile first (name and phone number)." });
  const b = readBody(event, 300000) || {};
  if (!SLUG.test(b.product_id || "")) return json(400, { error: "Invalid product." });
  if (!(await allowed(event, "review", 10, 3600))) return tooMany();
  const r = await rpc("submit_review", { p_customer: me.id, p_product: b.product_id, p_rating: Number(b.rating) || 0, p_title: str(b.title, 120), p_body: str(b.body, 2000) });
  if (!r.ok) return dbError(r);
  const photos = okPhotos(b.photos);
  if (photos.length) {
    let rid = typeof r.data === "string" ? r.data : r.data && (r.data.id || r.data.review_id);
    if (!/^[0-9a-f-]{36}$/i.test(String(rid || ""))) { const last = await sb("/rest/v1/reviews?select=id&customer_id=eq." + enc(me.id) + "&product_id=eq." + enc(b.product_id) + "&order=created_at.desc&limit=1"); rid = last.ok && last.data && last.data[0] && last.data[0].id; }
    if (/^[0-9a-f-]{36}$/i.test(String(rid || ""))) await sb("/rest/v1/reviews?id=eq." + enc(rid), { method: "PATCH", prefer: "return=minimal", body: { photos } });
  }
  return json(201, { ...r.data, message: "Thank you! Your review will appear after our team checks it." });
};
