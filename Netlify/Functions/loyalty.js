// Customer rewards. GET -> balance, history, referral code.  POST { action: "redeem" } or { action: "refer", code }
// Points are earned only on delivered orders (see _biz.onDelivered). Redeeming makes a one-time coupon. A friend's code can be used once, by a new customer with no delivered order.
const crypto = require("crypto");
const { json, sb, enc, str, readBody, getUser, allowed, tooMany, log } = require("./_lib");
const S = require("./_shop");
const B = require("./_biz");

exports.handler = async (event) => {
  const user = await getUser(event); if (!user) return json(401, { error: "Please log in." });
  const c = S.rows(await sb("/rest/v1/customers?select=id,full_name,referral_code&auth_user_id=eq." + user.id))[0]; if (!c) return json(404, { error: "Customer not found." });
  const cfg = await B.getCfg("loyalty_config");
  if (!cfg.enabled) return json(200, { enabled: false, message: "The rewards program is not open yet." });
  if (!(await allowed(event, "loyalty", 40, 3600))) return tooMany();

  if (event.httpMethod === "GET") {
    const [bal, hist, code, refs] = await Promise.all([B.balance(c.id), sb("/rest/v1/loyalty_ledger?select=points,reason,created_at&customer_id=eq." + enc(c.id) + "&order=created_at.desc&limit=20"), B.refCode(c), sb("/rest/v1/referrals?select=status&referrer_id=eq." + enc(c.id))]);
    return json(200, { enabled: true, balance: bal, history: S.rows(hist), referral_code: code, referrals: S.rows(refs).length, referrals_rewarded: S.rows(refs).filter((x) => x.status === "rewarded").length,
      rules: { earn: `${cfg.earn_per_100} point per PKR 100 on delivered orders`, redeem: `${cfg.redeem_points} points = PKR ${cfg.redeem_value} coupon`, referral: `${cfg.referral_points} points each for you and your friend after the friend's first delivered order` } });
  }
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  const b = readBody(event) || {}, action = str(b.action, 10);

  if (action === "redeem") {
    const need = Number(cfg.redeem_points);
    if ((await B.balance(c.id)) < need) return json(400, { error: `You need ${need} points to get a coupon.` });
    const code = "RW" + crypto.randomBytes(4).toString("hex").toUpperCase(), exp = new Date(Date.now() + Number(cfg.coupon_days || 60) * 86400000).toISOString();
    const cp = await sb("/rest/v1/coupons", { method: "POST", prefer: "return=minimal", body: { code, discount_type: "fixed", discount_value: Number(cfg.redeem_value), min_subtotal: 0, max_uses: 1, expires_at: exp, is_active: true } });
    if (!cp.ok) return json(500, { error: "Could not create the coupon. Your points were not used." });
    if (!(await B.award(c.id, -need, "redeem", code))) { await sb("/rest/v1/coupons?code=eq." + code, { method: "DELETE" }); return json(500, { error: "Could not use your points. Please try again." }); }
    await log(user.id, "customer", "loyalty.redeem", "coupon", code, { points: need });
    return json(200, { code, value: Number(cfg.redeem_value), expires_at: exp, balance: await B.balance(c.id) });
  }
  if (action === "refer") {
    const code = str(b.code, 12).toUpperCase(); if (!/^PC[0-9A-F]{6}$/.test(code)) return json(400, { error: "That referral code does not look right." });
    if (S.rows(await sb("/rest/v1/referrals?select=id&referred_id=eq." + enc(c.id))).length) return json(400, { error: "You have already used a referral code." });
    const done = S.rows(await sb("/rest/v1/orders?select=order_number&customer_id=eq." + enc(c.id) + "&status=eq.delivered&limit=1"));
    if (done.length) return json(400, { error: "Referral codes are only for new customers, before the first delivered order." });
    const ref = S.rows(await sb("/rest/v1/customers?select=id&referral_code=eq." + code))[0];
    if (!ref) return json(404, { error: "That referral code was not found." });
    if (ref.id === c.id) return json(400, { error: "You cannot use your own code." });
    const r = await sb("/rest/v1/referrals", { method: "POST", prefer: "return=minimal", body: { referrer_id: ref.id, referred_id: c.id } });
    if (!r.ok) return json(400, { error: "You have already used a referral code." });
    return json(200, { ok: true, message: `Done. You and your friend each get ${cfg.referral_points} points after your first delivered order.` });
  }
  return json(400, { error: "Unknown action." });
};
