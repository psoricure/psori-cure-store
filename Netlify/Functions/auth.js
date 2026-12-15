// Customer and staff accounts (Supabase Auth). Body: { action: "signup" | "login" | "refresh" | "logout" | "reset", ... }
const { json, base, key, readBody, str, rpc, allowed, tooMany, bearer, getUser } = require("./_lib");
const EMAIL = /^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$/;
const PASSWORD_OK = (p) => p.length >= 8 && p.length <= 72 && /[a-z]/i.test(p) && /[0-9]/.test(p);

async function auth(path, body, token, method) {
  if (!base() || !key()) return { ok: false, status: 500, data: {} };
  try {
    const res = await fetch(base() + "/auth/v1" + path, {
      method: method || "POST",
      headers: { apikey: key(), "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: JSON.stringify(body || {})
    });
    let data = {}; try { data = await res.json(); } catch (e) { /* empty */ }
    return { ok: res.ok, status: res.status, data: data || {} };
  } catch (e) { return { ok: false, status: 502, data: {} }; }
}

function authError(r) {
  const code = (r.data.error_code || r.data.code || r.data.error || "") + "";
  const msg = (r.data.msg || r.data.message || r.data.error_description || "") + "";
  if (/invalid_credentials|invalid_grant/i.test(code) || /invalid login/i.test(msg)) return json(400, { error: "Email or password is incorrect." });
  if (/email_not_confirmed/i.test(code) || /not confirmed/i.test(msg)) return json(400, { error: "Please confirm your email first. Check your inbox for our message." });
  if (/user_already_exists|email_exists/i.test(code) || /already registered/i.test(msg)) return json(400, { error: "An account with this email already exists. Please log in." });
  if (/same_password/i.test(code) || /different from the old/i.test(msg)) return json(400, { error: "Please choose a password that is different from your current one." });
  if (/weak_password/i.test(code) || /password/i.test(msg)) return json(400, { error: "Please choose a stronger password (at least 8 characters, with letters and numbers)." });
  if (/refresh_token/i.test(code) || /refresh token/i.test(msg)) return json(401, { error: "Please log in again." });
  if (r.status === 429) return json(429, { error: "Too many attempts. Please wait a few minutes and try again." });
  console.error("Auth error:", r.status, code, msg);
  return json(500, { error: "Something went wrong. Please try again." });
}

// Creates or links the customer record. Problems here never block the login itself.
async function linkCustomer(user, name, phone) {
  const meta = user.user_metadata || {};
  const r = await rpc("ensure_customer", {
    p_auth: user.id, p_email: user.email || "", p_verified: !!user.email_confirmed_at,
    p_name: name || meta.full_name || "", p_phone: phone || meta.phone || ""
  });
  if (r.ok) return null;
  const m = r.data && r.data.message;
  return typeof m === "string" && m.startsWith("PC:") ? m.slice(3) : "Please complete your profile.";
}

const session = (d, warning) => ({
  access_token: d.access_token, refresh_token: d.refresh_token, expires_in: d.expires_in,
  user: { id: d.user && d.user.id, email: d.user && d.user.email }, ...(warning ? { profile_warning: warning } : {})
});

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed." });
  const b = readBody(event) || {};
  const action = str(b.action, 20);
  const email = str(b.email, 120).toLowerCase(), password = String(b.password || "");

  if (action === "signup") {
    const name = str(b.name, 100), phone = str(b.phone, 20);
    if (!EMAIL.test(email)) return json(400, { error: "Please enter a valid email address." });
    if (!PASSWORD_OK(password))
      return json(400, { error: "Password must be at least 8 characters, with letters and numbers." });
    if (name.length < 2) return json(400, { error: "Please enter your full name." });
    if (!/^\+?[0-9 -]{10,18}$/.test(phone)) return json(400, { error: "Please enter a valid phone number." });
    if (!(await allowed(event, "signup", 5, 3600))) return tooMany();
    const r = await auth("/signup", { email, password, data: { full_name: name, phone } });
    if (!r.ok) return authError(r);
    if (!r.data.access_token) return json(200, { needs_confirmation: true, message: "Account created. Please check your email and click the link to confirm, then log in." });
    return json(200, session(r.data, await linkCustomer(r.data.user, name, phone)));
  }

  if (action === "login") {
    if (!EMAIL.test(email) || !password) return json(400, { error: "Please enter your email and password." });
    if (!(await allowed(event, "login", 10, 900))) return tooMany();
    const r = await auth("/token?grant_type=password", { email, password });
    if (!r.ok) return authError(r);
    return json(200, session(r.data, await linkCustomer(r.data.user)));
  }

  if (action === "refresh") {
    const rt = str(b.refresh_token, 500);
    if (!rt) return json(401, { error: "Please log in again." });
    if (!(await allowed(event, "refresh", 60, 900))) return tooMany();
    const r = await auth("/token?grant_type=refresh_token", { refresh_token: rt });
    return r.ok ? json(200, session(r.data)) : authError(r);
  }

  if (action === "logout") {
    const t = bearer(event);
    if (t) await auth("/logout", {}, t);
    return json(200, { ok: true });
  }


  // Send the confirmation email again (same answer whether or not the account exists)
  if (action === "resend") {
    if (!EMAIL.test(email)) return json(400, { error: "Please enter a valid email address." });
    if (!(await allowed(event, "resend", 3, 3600))) return tooMany();
    await auth("/resend", { type: "signup", email });
    return json(200, { message: "If this account is waiting for confirmation, we have sent the email again." });
  }

  // Change the password. A logged-in customer must give the current password.
  // After a reset-email link, the customer is allowed to set a new password without the old one (recovery: true).
  if (action === "password") {
    const token = bearer(event), user = await getUser(event);
    if (!token || !user) return json(401, { error: "Please log in again." });
    const next = String(b.new_password || "");
    if (!PASSWORD_OK(next)) return json(400, { error: "Password must be at least 8 characters, with letters and numbers." });
    if (!(await allowed(event, "pwchange", 8, 900))) return tooMany();
    if (b.recovery !== true) {
      const check = await auth("/token?grant_type=password", { email: user.email, password: String(b.current_password || "") });
      if (!check.ok) return json(400, { error: "Your current password is incorrect." });
    }
    const r = await auth("/user", { password: next }, token, "PUT");
    if (!r.ok) return authError(r);
    return json(200, { ok: true, message: "Your password has been changed." });
  }

  if (action === "reset") {
    if (!EMAIL.test(email)) return json(400, { error: "Please enter a valid email address." });
    if (!(await allowed(event, "reset", 5, 3600))) return tooMany();
    await auth("/recover", { email });
    // Same answer whether or not the email exists, so nobody can check who has an account.
    return json(200, { message: "If an account exists for this email, we have sent a password reset link." });
  }

  return json(400, { error: "Unknown action." });
};
