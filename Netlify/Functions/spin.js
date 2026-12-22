// Spin the Wheel. A logged-in customer can spin once per cooldown (default 7 days). The prize is chosen here on the server, never in the browser.
// A winning spin creates a one-use fixed-amount coupon. The shop owner switches it on and sets prizes in the settings row "spin_config".
// GET -> { enabled, can_spin, next_spin_at, prizes:[labels] }     POST { action:"spin" } -> { index, label, code?, value?, expires_at? }
const crypto = require("crypto");
const { json, sb, enc, str, readBody, getUser, getCustomer, allowed, tooMany, log } = require("./_lib");
const B = require("./_biz");

const clean = (cfg) => {
  const prizes = (Array.isArray(cfg.prizes) ? cfg.prizes : []).slice(0, 8).map((p) => ({ label: String(p.label || "").slice(0, 40), value: Math.max(0, Math.min(2000, Math.floor(Number(p.value) || 0))), weight: Math.max(0, Math.min(1000, Number(p.weight) || 0)) })).filter((p) => p.label);
  return { ...cfg, prizes, cooldown_days: Math.max(1, Math.min(90, Number(cfg.cooldown_days) || 7)), coupon_days: Math.max(1, Math.min(90, Number(cfg.coupon_days) || 14)), min_subtotal: Math.max(0, Number(cfg.min_subtotal) || 0) };
};
const lastSpin = async (cid, days) => {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const r = await sb("/rest/v1/spin_log?select=id,created_at&customer_id=eq." + enc(cid) + "&created_at=gte." + enc(since) + "&order=created_at.asc&limit=5");
  return r.ok ? r.data : null;
};

exports.handler = async (event) => {
  const user = await getUser(event); if (!user) return json(401, { error: "Please log in to spin the wheel." });
  const me = await getCustomer(user); if (!me) return json(400, { error: "Please complete your profile first." });
  const cfg = clean(await B.getCfg("spin_config"));
  if (!cfg.enabled || cfg.prizes.length < 2 || !cfg.prizes.some((p) => p.weight > 0)) return json(200, { enabled: false, message: "The wheel is not open yet. Please check back soon." });
  if (!(await allowed(event, "spin", 30, 3600))) return tooMany();
  const labels = cfg.prizes.map((p) => p.label);

  if (event.httpMethod === "GET") {
    const recent = await lastSpin(me.id, cfg.cooldown_days);
    if (recent === null) return json(200, { enabled: false, message: "The wheel is not open yet. Please check back soon." });
    const next = recent.length ? new Date(Date.parse(recent[0].created_at) + cfg.cooldown_days * 86400000).toISOString() : null;
    return json(200, { enabled: true, can_spin: !recent.length, next_spin_at: next, prizes: labels });
  }
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  if (str((readBody(event) || {}).action, 6) !== "spin") return json(400, { error: "Unknown action." });

  const before = await lastSpin(me.id, cfg.cooldown_days);
  if (before === null) return json(500, { error: "Please try again in a minute." });
  if (before.length) return json(429, { error: "You have already spun. Please come back on " + new Date(Date.parse(before[0].created_at) + cfg.cooldown_days * 86400000).toDateString() + "." });

  // pick the prize on the server
  const total = cfg.prizes.reduce((a, p) => a + p.weight, 0);
  let roll = crypto.randomInt(0, Math.max(1, Math.round(total * 100))) / 100, index = 0;
  for (let i = 0; i < cfg.prizes.length; i++) { if (roll < cfg.prizes[i].weight) { index = i; break; } roll -= cfg.prizes[i].weight; }
  const prize = cfg.prizes[index];

  // write the spin first, then check nobody else slipped in at the same moment (two taps, two tabs)
  const ins = await sb("/rest/v1/spin_log", { method: "POST", prefer: "return=representation", body: { customer_id: me.id, prize: prize.label } });
  if (!ins.ok || !ins.data || !ins.data[0]) return json(500, { error: "Please try again in a minute." });
  const mine = ins.data[0].id, again = await lastSpin(me.id, cfg.cooldown_days);
  if (again && again.length > 1 && again[0].id !== mine) { await sb("/rest/v1/spin_log?id=eq." + enc(mine), { method: "DELETE", prefer: "return=minimal" }); return json(429, { error: "You have already spun this week." }); }

  if (!prize.value) return json(200, { index, label: prize.label, won: false });
  const code = "SP" + crypto.randomBytes(4).toString("hex").toUpperCase(), exp = new Date(Date.now() + cfg.coupon_days * 86400000).toISOString();
  const cp = await sb("/rest/v1/coupons", { method: "POST", prefer: "return=minimal", body: { code, discount_type: "fixed", discount_value: prize.value, min_subtotal: cfg.min_subtotal, max_uses: 1, expires_at: exp, is_active: true } });
  if (!cp.ok) { await sb("/rest/v1/spin_log?id=eq." + enc(mine), { method: "DELETE", prefer: "return=minimal" }); return json(500, { error: "Could not create your coupon. You can spin again." }); }
  await sb("/rest/v1/spin_log?id=eq." + enc(mine), { method: "PATCH", prefer: "return=minimal", body: { coupon_code: code } });
  await log(user.id, "customer", "spin.win", "coupon", code, { prize: prize.label });
  return json(200, { index, label: prize.label, won: true, code, value: prize.value, min_subtotal: cfg.min_subtotal, expires_at: exp });
};
