// GET /api/bundles -> active bundles with their products and today's prices from the database.
// The saving shown here is only for display: the real discount is always worked out again at checkout.
const { json, sb, dbError } = require("./_lib");

exports.handler = async (event) => {
  if (event.httpMethod !== "GET") return json(405, { error: "Method not allowed." });
  const r = await sb("/rest/v1/bundles?select=slug,name,description,discount_type,discount_value,items:bundle_items(quantity,product:products(id,name,price,is_active))&is_active=eq.true&order=sort_order");
  if (!r.ok) {
    if (r.status === 404 || (r.data && /bundles/.test(r.data.message || ""))) return json(200, []); // Phase 4 SQL not run yet
    return dbError(r);
  }
  const list = [];
  for (const b of r.data) {
    const items = (b.items || []).filter(i => i.product);
    if (items.length < 1 || items.some(i => !i.product.is_active) || items.reduce((s, i) => s + i.quantity, 0) < 2) continue;
    const normal = items.reduce((s, i) => s + Number(i.product.price) * i.quantity, 0);
    const save = b.discount_type === "percent" ? Math.round(normal * Math.min(Number(b.discount_value), 100)) / 100 : Math.min(Number(b.discount_value), normal);
    list.push({ slug: b.slug, name: b.name, description: b.description,
      items: items.map(i => ({ product_id: i.product.id, name: i.product.name, quantity: i.quantity, price: Number(i.product.price) })),
      normal_price: normal, saving: save, bundle_price: normal - save });
  }
  return json(200, list, { "Cache-Control": "public, max-age=60" });
};
