const { json, sb, dbError } = require("./_lib");

exports.handler = async (event) => {
  if (event.httpMethod !== "GET") return json(405, { error: "Method not allowed." });
  const sel = "id,name,price,currency,description,ingredients,how_to,how_to_note,precautions,category:categories(name),images:product_images(url,alt,kind,sort_order)";
  const [p, av] = await Promise.all([
    sb("/rest/v1/products?select=" + sel + "&is_active=eq.true&order=name"),
    sb("/rest/v1/product_availability?select=product_id,variant_id,in_stock")
  ]);
  if (!p.ok || !av.ok) return dbError(p.ok ? av : p);
  const flag = {};
  for (const a of av.data) if (a.variant_id == null) flag[a.product_id] = a.in_stock;
  const list = p.data.map(x => {
    const images = (x.images || []).sort((m, n) => m.sort_order - n.sort_order);
    return { id: x.id, name: x.name, price: Number(x.price), currency: x.currency, category: x.category && x.category.name,
      description: x.description, ingredients: x.ingredients, howTo: x.how_to, howToNote: x.how_to_note, precautions: x.precautions,
      images, image: images[0] ? images[0].url : null, inStock: x.id in flag ? flag[x.id] : null };
  });
  return json(200, list, { "Cache-Control": "public, max-age=60" });
};
