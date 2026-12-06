// Staff only. Send the staff member's Supabase login token as: Authorization: Bearer <token>
const { json, sb, base, key, readBody, str } = require("./_lib");
const STATUS = ["pending", "confirmed", "packed", "shipped", "delivered", "cancelled", "returned"];
const PAY = ["pending", "paid", "failed", "refunded"];

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  const token = ((event.headers.authorization || event.headers.Authorization || "").match(/^Bearer (.+)$/) || [])[1];
  if (!token) return json(401, { error: "Please log in." });

  const u = await fetch(base() + "/auth/v1/user", { headers: { apikey: key(), Authorization: "Bearer " + token } });
  const user = u.ok ? await u.json() : null;
  if (!user || !/^[0-9a-f-]{36}$/i.test(user.id || "")) return json(401, { error: "Please log in again." });

  const roleRes = await sb("/rest/v1/admin_users?select=role&user_id=eq." + user.id);
  const role = roleRes.ok && roleRes.data && roleRes.data[0] && roleRes.data[0].role;
  if (!role) return json(403, { error: "You do not have access." });

  const b = readBody(event) || {};
  const num = str(b.order_number, 20), patch = {};
  if (!/^PC-[0-9]{4,10}$/.test(num)) return json(400, { error: "Invalid order number." });
  if (b.status !== undefined) { if (!STATUS.includes(b.status)) return json(400, { error: "Invalid status." }); patch.status = b.status; }
  if (b.payment_status !== undefined) {
    if (!PAY.includes(b.payment_status)) return json(400, { error: "Invalid payment status." });
    if (role === "support") return json(403, { error: "Only owners and managers can change payment status." });
    patch.payment_status = b.payment_status;
  }
  if (!Object.keys(patch).length) return json(400, { error: "Nothing to update." });

  const o = await sb("/rest/v1/orders?order_number=eq." + num, { method: "PATCH", body: patch, prefer: "return=representation" });
  if (!o.ok) return json(500, { error: "Something went wrong. Please try again." });
  if (!o.data || !o.data[0]) return json(404, { error: "Order not found." });
  if (patch.payment_status) await sb("/rest/v1/payments?order_id=eq." + o.data[0].id, { method: "PATCH", body: { status: patch.payment_status } });
  await sb("/rest/v1/activity_logs", { method: "POST", body: { actor_id: user.id, actor_role: role, action: "order.update", entity: "order", entity_id: num, details: patch } });
  return json(200, { order_number: num, status: o.data[0].status, payment_status: o.data[0].payment_status });
};
