// GET /api/reviews?product=naval-oil  -> approved reviews (all products if none given)
// POST { product_id, rating, title, body } -> logged-in customers only; saved as "pending" until staff approve it
const { json, sb, rpc, enc, readBody, str, dbError, allowed, tooMany, getUser, getCustomer, SLUG } = require("./_lib");

// Public name: first name and last initial only ("Ali K.")
const shortName = (n) => { const p = String(n || "").trim().split(/\s+/).filter(Boolean); return p.length ? p[0] + (p[1] ? " " + p[1][0].toUpperCase() + "." : "") : "Customer"; };

exports.handler = async (event) => {
  if (event.httpMethod === "GET") {
    const q = event.queryStringParameters || {};
    const pid = q.product && SLUG.test(q.product) ? q.product : null;
    const r = await sb("/rest/v1/reviews?select=id,product_id,rating,title,body,verified_purchase,created_at,customer:customers(full_name)&status=eq.approved"
      + (pid ? "&product_id=eq." + enc(pid) : "") + "&order=created_at.desc&limit=" + (pid ? 50 : 12));
    if (!r.ok) return dbError(r);
    const list = r.data.map(x => ({ id: x.id, product_id: x.product_id, rating: x.rating, title: x.title, body: x.body,
      verified_purchase: x.verified_purchase, created_at: x.created_at, name: shortName(x.customer && x.customer.full_name) }));
    return json(200, list, { "Cache-Control": "public, max-age=60" });
  }
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });

  const user = await getUser(event);
  if (!user) return json(401, { error: "Please log in to write a review." });
  const me = await getCustomer(user);
  if (!me) return json(400, { error: "Please complete your profile first (name and phone number)." });
  const b = readBody(event) || {};
  if (!SLUG.test(b.product_id || "")) return json(400, { error: "Invalid product." });
  if (!(await allowed(event, "review", 10, 3600))) return tooMany();
  const r = await rpc("submit_review", { p_customer: me.id, p_product: b.product_id, p_rating: Number(b.rating) || 0, p_title: str(b.title, 120), p_body: str(b.body, 2000) });
  if (!r.ok) return dbError(r);
  return json(201, { ...r.data, message: "Thank you! Your review will appear after our team checks it." });
};
