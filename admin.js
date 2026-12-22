// Staff only. Header: Authorization: Bearer <staff login token>
// GET  /api/admin?view=orders|products|categories|reviews|coupons|settings|messages|bundles|deletion_requests
// POST /api/admin { action: "...", ... }   (see docs/API.md)
// Roles: support can view orders and messages; owner and manager can change the shop.
const { json, sb, base, enc, readBody, str, dbError, getStaff, log, UUID, SLUG } = require("./_lib");

const MANAGERS = ["owner", "manager"];
const num = (v, min, max) => { const n = Number(v); return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 100) / 100 : null; };
const intOrNull = (v, min, max) => v === null || v === "" || v === undefined ? null : (Number.isInteger(Number(v)) && Number(v) >= min && Number(v) <= max ? Number(v) : undefined);
const bad = (m) => json(400, { error: m });
const ORDER_STATUS = require("./_orders").ALL_STATUS;

async function view(name, q, role) {
  if (name === "orders") {
    const status = ORDER_STATUS.includes(q.status) ? "&status=eq." + q.status : "";
    const limit = Math.min(Number(q.limit) || 50, 200);
    return sb("/rest/v1/orders?select=order_number,status,payment_status,payment_method,subtotal,shipping_fee,discount_total,total,currency,ship_name,ship_phone,ship_line1,ship_city,ship_province,ship_postal,notes,created_at,items:order_items(product_id,product_name,quantity,unit_price,line_total),shipments(courier,tracking_number,status)"
      + status + "&order=created_at.desc&limit=" + limit);
  }
  if (name === "messages") {
    return sb("/rest/v1/support_conversations?select=id,channel,subject,status,contact_name,contact_phone,contact_email,created_at,messages:support_messages(sender,body,created_at)&order=created_at.desc&limit=100");
  }
  if (!MANAGERS.includes(role)) return { forbidden: true };
  if (name === "products") return sb("/rest/v1/products?select=*,category:categories(id,name),images:product_images(id,kind,url,alt,sort_order),inventory(id,variant_id,quantity,low_stock_threshold)&order=name");
  if (name === "categories") return sb("/rest/v1/categories?select=*&order=sort_order");
  if (name === "reviews") {
    const st = ["pending", "approved", "rejected"].includes(q.status) ? "&status=eq." + q.status : "";
    const cols = "id,product_id,rating,title,body,verified_purchase,status,created_at,customer:customers(full_name)";
    const withPhotos = await sb("/rest/v1/reviews?select=" + cols + ",photos" + st + "&order=created_at.desc&limit=200");
    return withPhotos.ok ? withPhotos : sb("/rest/v1/reviews?select=" + cols + st + "&order=created_at.desc&limit=200");
  }
  if (name === "deletion_requests") return sb("/rest/v1/account_deletion_requests?select=id,status,reason,requested_at,resolved_at,customer:customers(full_name,email,phone)&order=requested_at.desc&limit=200");
  if (name === "coupons") return sb("/rest/v1/coupons?select=*&order=code");
  if (name === "settings") return sb("/rest/v1/settings?select=key,value,updated_at");
  if (name === "bundles") return sb("/rest/v1/bundles?select=*,items:bundle_items(product_id,quantity)&order=sort_order");
  return null;
}

async function saveProduct(b) {
  const id = str(b.id, 64);
  if (!SLUG.test(id) || id.length < 2) return { err: "Product ID must use small letters, numbers and dashes, e.g. naval-oil." };
  const row = {};
  if (b.name !== undefined) { row.name = str(b.name, 120); if (row.name.length < 2) return { err: "Please enter the product name." }; }
  if (b.price !== undefined) { row.price = num(b.price, 0, 10000000); if (row.price === null) return { err: "Please enter a valid price." }; }
  if (b.category_id !== undefined) { if (b.category_id !== null && !UUID.test(b.category_id)) return { err: "Invalid category." }; row.category_id = b.category_id; }
  for (const [f, max] of [["description", 5000], ["how_to", 2000], ["how_to_note", 1000], ["precautions", 2000], ["visual_description", 600]])
    if (b[f] !== undefined) row[f] = b[f] === null ? null : str(b[f], max) || null;
  if (b.ingredients !== undefined) {
    if (!Array.isArray(b.ingredients) || b.ingredients.length > 50) return { err: "Ingredients must be a list (up to 50)." };
    row.ingredients = b.ingredients.map(x => str(x, 120)).filter(Boolean);
  }
  if (b.is_active !== undefined) row.is_active = !!b.is_active;
  const existing = await sb("/rest/v1/products?select=id&id=eq." + enc(id));
  if (!existing.ok) return { r: existing };
  if (existing.data.length) {
    if (!Object.keys(row).length) return { err: "Nothing to update." };
    return { r: await sb("/rest/v1/products?id=eq." + enc(id), { method: "PATCH", prefer: "return=representation", body: row }), created: false };
  }
  if (!row.name || row.price === undefined) return { err: "A new product needs a name and a price." };
  return { r: await sb("/rest/v1/products", { method: "POST", prefer: "return=representation", body: { id, ...row } }), created: true };
}

exports.handler = async (event) => {
  const staff = await getStaff(event);
  if (staff.error) return staff.error;
  const { user, role } = staff;
  const isManager = MANAGERS.includes(role);

  if (event.httpMethod === "GET") {
    const q = event.queryStringParameters || {};
    const r = await view(str(q.view, 20), q, role);
    if (!r) return bad("Unknown view.");
    if (r.forbidden) return json(403, { error: "Only owners and managers can see this." });
    return r.ok ? json(200, r.data) : dbError(r);
  }
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  const b = readBody(event);
  if (!b) return bad("Invalid request.");
  const action = str(b.action, 40);
  if (!isManager) return json(403, { error: "Only owners and managers can make changes here." });
  const done = async (r, entity, entityId, details, status = 200) => {
    if (!r.ok) return dbError(r);
    await log(user.id, role, action, entity, entityId, details);
    return json(status, Array.isArray(r.data) && r.data.length === 1 ? r.data[0] : (r.data || { ok: true }));
  };

  switch (action) {
    case "product.save": {
      const s = await saveProduct(b);
      if (s.err) return bad(s.err);
      if (s.r.ok && !s.r.data.length) return json(404, { error: "Product not found." });
      return done(s.r, "product", b.id, { created: s.created }, s.created ? 201 : 200);
    }
    case "product.delete": {
      if (!SLUG.test(b.id || "")) return bad("Invalid product.");
      const used = await sb("/rest/v1/order_items?select=id&limit=1&product_id=eq." + enc(b.id));
      if (!used.ok) return dbError(used);
      if (used.data.length) { // keep order history intact: hide the product instead of deleting it
        const r = await sb("/rest/v1/products?id=eq." + enc(b.id), { method: "PATCH", body: { is_active: false } });
        if (!r.ok) return dbError(r);
        await log(user.id, role, "product.archive", "product", b.id);
        return json(200, { archived: true, message: "This product has orders, so it was hidden from the shop instead of deleted." });
      }
      return done(await sb("/rest/v1/products?id=eq." + enc(b.id), { method: "DELETE" }), "product", b.id, {});
    }
    case "inventory.set": {
      if (!SLUG.test(b.product_id || "")) return bad("Invalid product.");
      const qty = intOrNull(b.quantity, 0, 1000000), low = intOrNull(b.low_stock_threshold, 0, 1000000);
      if (qty === undefined || low === undefined) return bad("Stock must be a whole number, or empty if not confirmed.");
      const ex = await sb("/rest/v1/inventory?select=id&variant_id=is.null&product_id=eq." + enc(b.product_id));
      if (!ex.ok) return dbError(ex);
      const r = ex.data.length
        ? await sb("/rest/v1/inventory?id=eq." + ex.data[0].id, { method: "PATCH", prefer: "return=representation", body: { quantity: qty, low_stock_threshold: low } })
        : await sb("/rest/v1/inventory", { method: "POST", prefer: "return=representation", body: { product_id: b.product_id, quantity: qty, low_stock_threshold: low } });
      if (!r.ok && r.data && r.data.code === "23503") return json(404, { error: "Product not found." });
      return done(r, "inventory", b.product_id, { quantity: qty });
    }
    case "image.upload_url": {
      if (!SLUG.test(b.product_id || "")) return bad("Invalid product.");
      const types = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
      const ext = types[b.content_type];
      if (!ext) return bad("Only JPG, PNG or WebP images are allowed (5 MB maximum).");
      const path = b.product_id + "/" + Date.now() + "-" + Math.random().toString(36).slice(2, 8) + "." + ext;
      const r = await sb("/storage/v1/object/upload/sign/product-images/" + path, { method: "POST", body: {} });
      if (!r.ok || !r.data || !r.data.url) return dbError(r);
      await log(user.id, role, action, "product", b.product_id, { path });
      return json(200, { upload_url: base() + "/storage/v1" + r.data.url, public_url: base() + "/storage/v1/object/public/product-images/" + path, method: "PUT", content_type: b.content_type });
    }
    case "image.add": {
      if (!SLUG.test(b.product_id || "")) return bad("Invalid product.");
      const url = str(b.url, 500), pub = base() + "/storage/v1/object/public/product-images/";
      if (!(url.startsWith(pub) || /^\/[a-z0-9._-]+\.(jpe?g|png|webp|mp4)$/i.test(url) || /^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//.test(url)))
        return bad("Use an image uploaded to the shop (or a YouTube link for videos).");
      const kind = b.kind === "video" ? "video" : "image";
      return done(await sb("/rest/v1/product_images", { method: "POST", prefer: "return=representation",
        body: { product_id: b.product_id, kind, url, alt: str(b.alt, 120) || null, sort_order: intOrNull(b.sort_order, 0, 100) || 0 } }), "product_image", b.product_id, { url }, 201);
    }
    case "image.delete": {
      if (!UUID.test(b.id || "")) return bad("Invalid image.");
      return done(await sb("/rest/v1/product_images?id=eq." + b.id, { method: "DELETE" }), "product_image", b.id, {});
    }
    case "category.save": {
      const row = { name: str(b.name, 80), slug: str(b.slug, 64), sort_order: intOrNull(b.sort_order, 0, 1000) || 0, is_active: b.is_active !== false };
      if (row.name.length < 2 || !SLUG.test(row.slug)) return bad("Please enter a category name and a slug (small letters and dashes).");
      if (b.id && !UUID.test(b.id)) return bad("Invalid category.");
      const r = b.id
        ? await sb("/rest/v1/categories?id=eq." + b.id, { method: "PATCH", prefer: "return=representation", body: row })
        : await sb("/rest/v1/categories", { method: "POST", prefer: "return=representation", body: row });
      if (!r.ok && r.data && r.data.code === "23505") return bad("A category with this slug already exists.");
      return done(r, "category", row.slug, {}, b.id ? 200 : 201);
    }
    case "review.moderate": {
      if (!UUID.test(b.id || "") || !["approved", "rejected", "pending"].includes(b.status)) return bad("Invalid review or status.");
      return done(await sb("/rest/v1/reviews?id=eq." + b.id, { method: "PATCH", prefer: "return=representation", body: { status: b.status } }), "review", b.id, { status: b.status });
    }
    case "coupon.save": {
      const code = str(b.code, 30).toUpperCase();
      if (!/^[A-Z0-9_-]{3,30}$/.test(code)) return bad("Coupon code: 3 to 30 letters or numbers.");
      if (!["percent", "fixed"].includes(b.discount_type)) return bad("Discount type must be percent or fixed.");
      const value = num(b.discount_value, 0.01, b.discount_type === "percent" ? 100 : 10000000);
      if (value === null) return bad("Please enter a valid discount.");
      const maxUses = intOrNull(b.max_uses, 1, 1000000);
      if (maxUses === undefined) return bad("Max uses must be a whole number, or empty for no limit.");
      const date = (v) => (v ? (isNaN(Date.parse(v)) ? undefined : new Date(v).toISOString()) : null);
      const starts = date(b.starts_at), expires = date(b.expires_at);
      if (starts === undefined || expires === undefined) return bad("Please enter valid dates.");
      const row = { code, discount_type: b.discount_type, discount_value: value, min_subtotal: num(b.min_subtotal || 0, 0, 10000000) || 0,
        max_uses: maxUses, starts_at: starts, expires_at: expires, is_active: b.is_active !== false };
      return done(await sb("/rest/v1/coupons?on_conflict=code", { method: "POST", prefer: "resolution=merge-duplicates,return=representation", body: row }), "coupon", code, row);
    }
    case "deletion.resolve": {
      if (!UUID.test(b.id || "") || !["approved", "rejected", "completed"].includes(b.status)) return bad("Invalid request or status.");
      return done(await sb("/rest/v1/account_deletion_requests?id=eq." + b.id, { method: "PATCH", prefer: "return=representation", body: { status: b.status, resolved_at: new Date().toISOString(), resolved_by: user.id } }), "deletion_request", b.id, { status: b.status });
    }
    case "settings.save": {
      if (b.key !== "shipping_fee") return bad("Only the shipping fee can be changed here.");
      const v = num(b.value, 0, 100000);
      if (v === null) return bad("Please enter a valid shipping fee.");
      return done(await sb("/rest/v1/settings?key=eq.shipping_fee", { method: "PATCH", prefer: "return=representation", body: { value: String(v) } }), "setting", "shipping_fee", { value: v });
    }
    case "bundle.save": {
      const slug = str(b.slug, 64);
      if (!/^[a-z0-9-]{2,64}$/.test(slug)) return bad("Bundle ID must use small letters, numbers and dashes, e.g. oil-duo.");
      const name = str(b.name, 120);
      if (name.length < 2) return bad("Please enter the bundle name.");
      if (!["percent", "fixed"].includes(b.discount_type)) return bad("Discount type must be percent or fixed.");
      const value = num(b.discount_value, 0.01, b.discount_type === "percent" ? 100 : 10000000);
      if (value === null) return bad("Please enter a valid discount.");
      const items = Array.isArray(b.items) ? b.items : [];
      if (items.length < 1 || items.length > 10) return bad("A bundle needs 1 to 10 products.");
      const seen = new Set(), rows = [];
      for (const i of items) {
        const qty = Number(i && i.quantity || 1);
        if (!i || !SLUG.test(i.product_id || "") || seen.has(i.product_id) || !Number.isInteger(qty) || qty < 1 || qty > 10) return bad("Each bundle item needs a product and a quantity from 1 to 10 (no repeats).");
        seen.add(i.product_id); rows.push({ product_id: i.product_id, quantity: qty });
      }
      if (rows.reduce((s, i) => s + i.quantity, 0) < 2) return bad("A bundle needs at least 2 items in total.");
      const r = await sb("/rest/v1/bundles?on_conflict=slug", { method: "POST", prefer: "resolution=merge-duplicates,return=representation",
        body: { slug, name, description: str(b.description, 500) || null, discount_type: b.discount_type, discount_value: value,
                is_active: b.is_active !== false, sort_order: intOrNull(b.sort_order, 0, 1000) || 0 } });
      if (!r.ok) return dbError(r);
      const id = r.data[0].id;
      const del = await sb("/rest/v1/bundle_items?bundle_id=eq." + id, { method: "DELETE" });
      if (!del.ok) return dbError(del);
      const ins = await sb("/rest/v1/bundle_items", { method: "POST", body: rows.map(x => ({ bundle_id: id, ...x })) });
      if (!ins.ok) return ins.data && ins.data.code === "23503" ? bad("One of the products was not found.") : dbError(ins);
      await log(user.id, role, action, "bundle", slug, { items: rows, discount_type: b.discount_type, discount_value: value });
      return json(200, { ...r.data[0], items: rows });
    }
    case "bundle.delete": {
      if (!/^[a-z0-9-]{2,64}$/.test(b.slug || "")) return bad("Invalid bundle.");
      return done(await sb("/rest/v1/bundles?slug=eq." + enc(b.slug), { method: "DELETE" }), "bundle", b.slug, {});
    }
    default:
      return bad("Unknown action.");
  }
};
