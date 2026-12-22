// PSORI CURE smart shopping: accounts, wishlist, search, filters, sorting, recently viewed,
// comparison, bundles and AI search. Loaded after main.js on every page.
(function () {
  const K = { wish: "pc_wish", recent: "pc_recent", cmp: "pc_compare", sess: "pc_session" };
  const MAX_COMPARE = 3;
  const byId = id => PRODUCTS.find(p => p.id === id);

  // ================= Small pop-up window (modal) =================
  const modal = document.createElement("div");
  modal.id = "pcModal"; modal.className = "modal"; modal.hidden = true;
  modal.innerHTML = '<div class="mbox" role="dialog" aria-modal="true" aria-labelledby="mTitle"><button class="mclose" aria-label="Close">×</button><div id="mBody"></div></div>';
  document.body.appendChild(modal);
  let lastFocus = null, modalKind = "";
  function openModal(html) {
    lastFocus = document.activeElement; modalKind = "";
    $("#mBody").innerHTML = html; modal.hidden = false; document.body.classList.add("noscroll");
    const f = modal.querySelector("input,button:not(.mclose),a"); (f || modal.querySelector(".mclose")).focus();
  }
  function closeModal() { modal.hidden = true; modalKind = ""; document.body.classList.remove("noscroll"); if (lastFocus) lastFocus.focus(); }
  modal.addEventListener("click", e => { if (e.target === modal || e.target.closest(".mclose")) closeModal(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !modal.hidden) closeModal(); });

  // ================= Header buttons: wishlist and account =================
  const cartBtn = $("#cartOpen");
  if (cartBtn) {
    cartBtn.insertAdjacentHTML("beforebegin", '<div class="hbtns"><button class="hbtn" id="wishOpen" aria-label="Open wishlist">♡ <b id="wishCount">0</b></button><button class="hbtn" id="acctOpen">Account</button></div>');
    const box = document.querySelector(".hbtns"); box.appendChild(cartBtn);
  }

  // ================= Accounts (login, sign up, profile, orders) =================
  let session = store.get(K.sess, null);
  window.PC_AUTH = session ? { token: session.access_token, email: session.email } : null;
  function setSession(s) {
    session = s ? { access_token: s.access_token, refresh_token: s.refresh_token, email: (s.user && s.user.email) || (session && session.email),
                    expires_at: Date.now() + (Number(s.expires_in) || 3600) * 1000 } : null;
    store.set(K.sess, session);
    window.PC_AUTH = session ? { ...(window.PC_AUTH || {}), token: session.access_token, email: session.email } : null;
    updateHeader();
  }
  window.PCEnsure = () => ensureToken();
  async function ensureToken() {
    if (!session) return null;
    if (Date.now() > session.expires_at - 60000) {
      try { setSession(await api("auth", { action: "refresh", refresh_token: session.refresh_token })); }
      catch (e) { setSession(null); return null; }
    }
    return session.access_token;
  }
  async function loadAccount() {
    if (!(await ensureToken())) return null;
    try {
      const a = await api("account");
      Object.assign(window.PC_AUTH, { profile: a.customer, addresses: a.addresses || [], orders: a.orders || [], needs_profile: !!a.needs_profile, serverCart: a.cart || [], serverWish: a.wishlist || [], verified: !!a.email_verified, prefs: a.prefs, prefs_available: a.prefs_available, deletion: a.deletion });
      updateHeader(); return a;
    } catch (e) { if (e.status === 401) setSession(null); return null; }
  }
  function updateHeader() {
    const b = $("#acctOpen"); if (!b) return;
    const p = window.PC_AUTH && window.PC_AUTH.profile;
    b.textContent = window.PC_AUTH ? (p && p.name ? p.name.split(" ")[0] : "My account") : "Login";
  }

  // merge the cart and wishlist from this device with the ones saved on the account
  let syncing = false;
  async function mergeAfterLogin() {
    const a = await loadAccount(); if (!a || a.needs_profile) return;
    syncing = true;
    for (const s of a.cart || []) {
      const p = byId(s.product_id); if (!p) continue;
      const it = cart.find(i => i.id === p.id);
      if (it) it.qty = Math.min(MAX_QTY, Math.max(it.qty, s.quantity)); else cart.push({ id: p.id, name: p.name, price: p.price, qty: Math.min(MAX_QTY, s.quantity) });
    }
    const local = store.get(K.wish, []), server = a.wishlist || [];
    for (const id of local) if (!server.includes(id)) { try { await api("account", { action: "wishlist.add", product_id: id }); } catch (e) {} }
    store.set(K.wish, [...new Set([...server, ...local])].filter(id => byId(id)));
    syncing = false;
    afterCartChange(); updateHearts(); pushCart();
  }
  let cartTimer;
  function pushCart() {
    if (!window.PC_AUTH || !window.PC_AUTH.profile || syncing) return;
    clearTimeout(cartTimer);
    cartTimer = setTimeout(async () => {
      if (!(await ensureToken())) return;
      try { await api("account", { action: "cart.save", items: cart.map(i => ({ product_id: i.id, quantity: i.qty })) }); } catch (e) {}
    }, 1200);
  }
  window.addEventListener("cart:changed", pushCart);
  window.addEventListener("order:placed", () => { if (window.PC_AUTH) loadAccount(); });

  const statusLabel = PC_LABEL;
  const DASH_TABS = [["orders", "Orders"], ["wishlist", "Wishlist"], ["addresses", "Addresses"], ["profile", "Profile"], ["rewards", "Rewards"], ["diary", "Skin Diary"], ["spin", "Spin & Win"], ["settings", "Settings"], ["support", "Support"]];
  let dash = "orders";
  const fmtDate = d => { const x = new Date(d); return isNaN(x) ? "" : x.toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" }); };
  const uniqItems = o => { const seen = {}; return (o.items || []).filter(i => !seen[i.product_id] && (seen[i.product_id] = 1)); };

  function trackHTML(o) {
    const sh = (o.shipments || [])[0];
    const link = sh && sh.tracking_url && /^https:\/\//.test(sh.tracking_url) ? ` <a class="all" href="${esc(sh.tracking_url)}" target="_blank" rel="noopener">Courier tracking page</a>` : "";
    return `${pcTimeline(o)}
      ${sh && (sh.courier || sh.tracking_number) ? `<p class="fine">Courier: ${esc(sh.courier || "—")}${sh.tracking_number ? " · Tracking no. " + esc(sh.tracking_number) : ""}${link}<br>Courier details are updated by our team.</p>` : '<p class="fine">Courier details will appear here once your order is shipped.</p>'}
      ${pcRequestNote(o.request)}
      <div class="wad"><h4 class="wahead">Need help with this order?</h4>${waHelp(o.order_number)}</div>`;
  }
  const CANCELLABLE = ["pending", "confirmed", "processing", "packed"];
  function requestBtn(o) {
    if (o.request && o.request.status === "pending") return "";
    if (CANCELLABLE.includes(o.status)) return `<button class="btn ghost" data-req="cancel" data-num="${esc(o.order_number)}">Cancel order</button>`;
    if (o.status === "delivered") return `<button class="btn ghost" data-req="return" data-num="${esc(o.order_number)}">Request a return</button>`;
    return "";
  }
  function ordersHTML(orders) {
    if (!orders.length) return '<p class="fine">No orders yet. When you order while logged in, it appears here.</p>';
    return `<div class="olist">${orders.map(o => `<article class="ocard"><div class="ohead"><div><strong>${esc(o.order_number)}</strong><span class="fine">${esc(fmtDate(o.created_at))}</span></div>
      <div class="end"><span class="tag${o.status === "delivered" ? " in" : ""}${o.status === "cancelled" || o.status === "returned" ? " out" : ""}">${esc(statusLabel[o.status] || o.status)}</span><span class="price">${moneyP(o.total)}</span></div></div>
      <ul class="oitems">${(o.items || []).map(i => `<li>${esc(i.product_name)} × ${Number(i.quantity)}</li>`).join("")}</ul>
      ${o.request && o.request.status === "pending" ? pcRequestNote(o.request) : ""}<details class="otrack"><summary>Track this order</summary>${trackHTML(o)}</details>
      <div class="btnrow">${requestBtn(o)}<button class="btn ghost" data-reorder="${esc(o.order_number)}">Order again</button><button class="btn ghost" data-invoice="${esc(o.order_number)}">Invoice</button>${o.status === "delivered" ? `<button class="btn ghost" data-review="${esc(o.order_number)}">Write a review</button>` : ""}</div></article>`).join("")}</div>`;
  }
  function wishListHTML() {
    const items = wish().map(byId).filter(Boolean);
    return items.length ? `<div id="wishList" class="olist">${items.map(p => `<div class="orow"><a class="thumb" tabindex="-1" aria-hidden="true" href="/product/${esc(p.id)}"><img src="${esc(p.image)}" alt=""></a>
      <div><strong>${esc(p.name)}</strong><span class="price">${money(p.price)}</span> ${availHTML(p)}</div>
      <div class="end"><button class="btn" data-add="${esc(p.id)}" ${p.stock === 0 ? "disabled" : ""}>Add to cart</button><button class="link" data-wish="${esc(p.id)}">Remove</button></div></div>`).join("")}</div>`
      : '<div id="wishList"><p class="fine">Your wishlist is empty. Tap ♡ on any product to save it here.</p></div>';
  }
  function addressesHTML(addr) {
    return `${addr.map(a => `<div class="orow"><div><strong>${esc(a.label || "Address")}${a.is_default ? ' <span class="tag in">Default</span>' : ""}</strong><span class="fine">${esc(a.line1)}, ${esc(a.city)}${a.province ? ", " + esc(a.province) : ""}${a.postal_code ? " " + esc(a.postal_code) : ""}</span></div>
      <div class="end">${a.is_default ? "" : `<button class="link" data-defaddr="${esc(a.id)}">Make default</button>`}<button class="link" data-deladdr="${esc(a.id)}">Remove</button></div></div>`).join("") || '<p class="fine">No saved address yet.</p>'}
      <h4>Add an address</h4>
      <form id="addrForm" class="form" novalidate><label>Label (optional)<input name="label" maxlength="40" placeholder="Home, Office"></label>
      <label>Full address<input name="line1" maxlength="200" placeholder="House, street, area" required></label>
      <div class="two"><label>City<input name="city" maxlength="80" required></label><label>Province<input name="province" maxlength="80"></label></div>
      <label>Postal code (optional)<input name="postal_code" maxlength="12"></label>
      <label class="opt"><input type="checkbox" name="is_default"> Use as my default address</label>
      <p class="err" role="alert"></p><button class="btn ghost" type="submit">Save address</button></form>`;
  }
  function profileHTML(A, p) {
    return `<form id="editProfileForm" class="form" novalidate><label>Full name<input name="name" required maxlength="100" value="${esc(p.name || "")}" autocomplete="name"></label>
      <label>Phone (WhatsApp)<input name="phone" required maxlength="20" inputmode="tel" value="${esc(p.phone || "")}" autocomplete="tel"></label>
      <label>Email<input value="${esc(p.email || A.email || "")}" disabled></label>
      <p class="fine">To change your email address, message us on WhatsApp.</p>
      <p class="err" role="alert"></p><button class="btn" type="submit">Save profile</button></form>
      <h4>Change password</h4>
      <form id="pwForm" class="form" novalidate><label>Current password<input name="current" type="password" required maxlength="72" autocomplete="current-password"></label>
      <label>New password<input name="next" type="password" required minlength="8" maxlength="72" autocomplete="new-password"></label>
      <p class="fine">At least 8 characters, with letters and numbers.</p>
      <p class="err" role="alert"></p><button class="btn ghost" type="submit">Change password</button></form>
      <div class="row" style="margin-top:.6rem"><button class="link" data-logout>Log out</button></div>`;
  }
  function settingsHTML(A) {
    const P = A.prefs || {}, chk = k => P[k] ? "checked" : "";
    if (A.prefs_available === false) return '<p class="fine">Settings are not available right now. Please try again later.</p>';
    const del = A.deletion && A.deletion.status === "pending" ? A.deletion : null;
    return `<form id="prefsForm" class="form" novalidate>
      <h4>Notifications</h4>
      <label class="opt"><input type="checkbox" name="notify_order_updates" ${chk("notify_order_updates")}> Updates about my orders</label>
      <label class="opt"><input type="checkbox" name="notify_whatsapp" ${chk("notify_whatsapp")}> Contact me on WhatsApp</label>
      <label class="opt"><input type="checkbox" name="notify_email" ${chk("notify_email")}> Contact me by email</label>
      <label class="opt"><input type="checkbox" name="notify_promotions" ${chk("notify_promotions")}> Offers and new products</label>
      <h4>Privacy</h4>
      <label class="opt"><input type="checkbox" name="marketing_consent" ${chk("marketing_consent")}> I agree to receive marketing messages</label>
      <label class="opt"><input type="checkbox" name="anonymous_reviews" ${chk("anonymous_reviews")}> Hide my name on my reviews (shown as “Verified customer”)</label>
      <p class="err" role="alert"></p><button class="btn" type="submit">Save settings</button></form>
      <h4>Shopping memory</h4>
      <p class="fine">Choose whether we remember your product choices to improve recommendations. You can view, switch off or delete it any time.</p>
      <a class="btn ghost" href="/discover#memory">Manage shopping memory</a>
      <h4>My data</h4>
      <p class="fine">Download a copy of the information we keep about your account.</p>
      <button class="btn ghost" data-export>Download my data</button>
      <h4>Delete my account</h4>
      ${del ? `<p class="note">Your deletion request was received${fmtDate(del.requested_at) ? " on " + esc(fmtDate(del.requested_at)) : ""}. Our team will review it and contact you.</p><button class="link" data-cancel-del>Cancel my request</button>`
        : `<p class="fine">Send a request to delete your account. We keep order records we must legally keep, and remove the rest of your personal details.</p>
      <form id="delForm" class="form" novalidate><label>Reason (optional)<textarea name="reason" rows="2" maxlength="500"></textarea></label>
      <p class="err" role="alert"></p><button class="btn ghost" type="submit">Request account deletion</button></form>`}`;
  }
  function supportHTML(A) {
    const last = (A.orders || [])[0] ? A.orders[0].order_number : "";
    return `<p>Need help with an order or a product? Message us on WhatsApp, or send a message through the contact form.</p>
      <div class="btnrow"><button class="btn" data-supportform>Send us a message</button>${WA_ON ? `<a class="btn ghost" target="_blank" rel="noopener" href="${wa("Hello PSORI CURE! I need help with my account" + (last ? " (latest order " + last + ")" : "") + ".")}">Chat on WhatsApp</a>` : ""}</div>
      <h4 class="wahead">What do you need help with?</h4>${waHelp(last)}
      <h4 class="wahead">Your chat history</h4><p class="fine">Chats with our assistant are saved only if you tick "Save this chat". You can view or delete them here.</p>
      <div class="btnrow"><button class="btn ghost" data-ai-hist>View saved chats</button><button class="btn ghost" data-ai-forget>Delete saved chats</button></div><div id="aiHist"></div>`;
  }


  function accountView(tab, note) {
    const A = window.PC_AUTH;
    if (!A) {
      const login = tab !== "signup" && tab !== "reset";
      openModal(`<h3 id="mTitle">${tab === "signup" ? "Create your account" : tab === "reset" ? "Reset your password" : "Log in"}</h3>
        ${note ? `<p class="note">${esc(note)}</p>` : ""}
        <div class="tabs"><button class="${login ? "on" : ""}" data-acct="login">Log in</button><button class="${tab === "signup" ? "on" : ""}" data-acct="signup">Create account</button></div>
        <form id="authForm" class="form" novalidate data-mode="${tab || "login"}">
          ${tab === "signup" ? '<label>Full name<input name="name" required maxlength="100" autocomplete="name"></label><label>Phone (WhatsApp)<input name="phone" required maxlength="20" inputmode="tel" autocomplete="tel" placeholder="03XX XXXXXXX"></label>' : ""}
          <label>Email<input name="email" type="email" required maxlength="120" autocomplete="email"></label>
          ${tab === "reset" ? "" : `<label>Password<input name="password" type="password" required minlength="8" maxlength="72" autocomplete="${tab === "signup" ? "new-password" : "current-password"}"></label>`}
          ${tab === "signup" ? '<p class="fine">At least 8 characters, with letters and numbers.</p>' : ""}
          <p class="err" id="authErr" role="alert"></p>
          <button class="btn" type="submit">${tab === "signup" ? "Create account" : tab === "reset" ? "Send reset link" : "Log in"}</button>
          ${login ? '<button type="button" class="link" data-acct="reset">Forgot password?</button>' : ""}
        </form>
        <p class="fine">You can also order without an account. An account saves your cart, wishlist and order history.</p>`);
      return;
    }
    if (A.needs_profile) {
      openModal(`<h3 id="mTitle">Complete your profile</h3>${note ? `<p class="note">${esc(note)}</p>` : ""}
        <form id="profileForm" class="form" novalidate><label>Full name<input name="name" required maxlength="100" autocomplete="name"></label>
        <label>Phone (WhatsApp)<input name="phone" required maxlength="20" inputmode="tel" autocomplete="tel"></label>
        <p class="err" id="authErr" role="alert"></p><button class="btn" type="submit">Save</button></form>
        <button class="link" data-logout>Log out</button>`);
      return;
    }
    if (DASH_TABS.some(t => t[0] === tab)) dash = tab;
    const p = A.profile || {};
    const body = { orders: () => ordersHTML(A.orders || []), wishlist: wishListHTML, addresses: () => addressesHTML(A.addresses || []),
      profile: () => profileHTML(A, p), rewards: () => '<div id="rewBox"><p class="fine">Loading your rewards...</p></div>', diary: () => '<div id="xBox"></div>', spin: () => '<div id="xBox"></div>', settings: () => settingsHTML(A), support: () => supportHTML(A) }[dash]();
    openModal(`<h3 id="mTitle">Hello, ${esc((p.name || "").split(" ")[0] || "there")}</h3>
      ${note ? `<p class="note" role="status">${esc(note)}</p>` : ""}
      <p class="fine">${esc(p.email || A.email || "")} · ${esc(p.phone || "")} ${A.verified ? '<span class="tag in">Email verified</span>' : '<span class="tag out">Email not verified</span> <button class="link" data-resend>Send verification email</button>'}</p>
      <div class="tabs dtabs" role="tablist">${DASH_TABS.map(([k, l]) => `<button role="tab" aria-selected="${dash === k}" class="${dash === k ? "on" : ""}" data-dtab="${k}">${l}</button>`).join("")}</div>
      <div class="dbody">${body}</div>`);
    modalKind = "dash";
    if (dash === "rewards") loadRewards();
    if ((dash === "diary" || dash === "spin") && window.PCExtras) window.PCExtras.mount(dash, $("#xBox"));
  }

  // Rewards: points, coupons and referral code (the server decides whether the program is open)
  async function loadRewards(note) {
    const box = $("#rewBox"); if (!box) return;
    try {
      await ensureToken(); const R = await api("loyalty");
      if (!R.enabled) { box.innerHTML = '<p class="fine">' + esc(R.message || "The rewards program is not open yet.") + "</p>"; return; }
      box.innerHTML = (note ? '<p class="note" role="status">' + esc(note) + "</p>" : "") + `<p><b style="font-size:1.6rem">${R.balance}</b> points</p>
        <p class="fine">${esc(R.rules.earn)}. ${esc(R.rules.redeem)}.</p>
        <button class="btn" data-redeem>Get my coupon</button>
        <h4>Invite a friend</h4><p class="fine">Your code: <b>${esc(R.referral_code || "")}</b>. ${esc(R.rules.referral)}. Friends who joined: ${R.referrals_rewarded} rewarded of ${R.referrals}.</p>
        <h4>Have a friend's code?</h4><form id="refForm" class="form" novalidate><label>Referral code<input name="code" maxlength="12" autocomplete="off"></label><p class="err" role="alert"></p><button class="btn ghost" type="submit">Use code</button></form>
        <h4>History</h4>${R.history.length ? "<ul>" + R.history.map(h => `<li>${h.points > 0 ? "+" : ""}${h.points} (${esc(String(h.reason).replace(/_/g, " "))})</li>`).join("") + "</ul>" : '<p class="fine">No points yet. You earn points when an order is delivered.</p>'}`;
    } catch (x) { box.innerHTML = '<p class="fine">' + esc(x.message) + "</p>"; }
  }

  // Set a new password after the customer opens the link in the reset email
  function newPasswordView(note) {
    openModal(`<h3 id="mTitle">Choose a new password</h3>${note ? `<p class="note">${esc(note)}</p>` : ""}
      <form id="newPwForm" class="form" novalidate><label>New password<input name="next" type="password" required minlength="8" maxlength="72" autocomplete="new-password"></label>
      <label>Repeat new password<input name="again" type="password" required minlength="8" maxlength="72" autocomplete="new-password"></label>
      <p class="fine">At least 8 characters, with letters and numbers.</p>
      <p class="err" role="alert"></p><button class="btn" type="submit">Save new password</button></form>`);
  }

  function requestView(kind, num) {
    const cancel = kind === "cancel";
    openModal(`<h3 id="mTitle">${cancel ? "Cancel this order" : "Request a return"}</h3><p class="fine">Order ${esc(num)}. ${cancel ? "You can cancel until your order is shipped." : "Returns can be requested within 7 days of delivery."} Our team will confirm by message.</p>
      <form id="requestForm" class="form" novalidate><input type="hidden" name="order_number" value="${esc(num)}"><input type="hidden" name="kind" value="${esc(kind)}">
      <label>${cancel ? "Reason (optional)" : "Why do you want to return it?"}<textarea name="reason" rows="3" maxlength="300" ${cancel ? "" : "required"}></textarea></label>
      <p class="err" role="alert"></p><button class="btn" type="submit">${cancel ? "Send cancellation" : "Send return request"}</button></form>
      <button class="link" data-dtab="orders">&larr; Back to my account</button>`);
  }
  function reviewView(num) {
    const o = ((window.PC_AUTH || {}).orders || []).find(x => x.order_number === num); if (!o) return;
    openModal(`<h3 id="mTitle">Write a review</h3><p class="fine">Order ${esc(num)}. Your review is shown after our team checks it.</p>
      <form id="reviewForm" class="form" novalidate>
      <label>Product<select name="product_id">${uniqItems(o).map(i => `<option value="${esc(i.product_id)}">${esc(i.product_name)}</option>`).join("")}</select></label>
      <label>Rating<select name="rating">${[5, 4, 3, 2, 1].map(n => `<option value="${n}">${"★".repeat(n)}${"☆".repeat(5 - n)} (${n} of 5)</option>`).join("")}</select></label>
      <label>Title (optional)<input name="title" maxlength="120"></label>
      <label>Your review<textarea name="body" rows="4" maxlength="2000" required></textarea></label>
      <label>Photos (optional, up to 2)<input type="file" name="photos" accept="image/*" multiple></label>
      <p class="err" role="alert"></p><button class="btn" type="submit">Submit review</button></form>
      <button class="link" data-dtab="orders">&larr; Back to my account</button>`);
  }

  // Printable invoice (opens in a new tab: use Print, then “Save as PDF”)
  function openInvoice(num) {
    const A = window.PC_AUTH || {}, p = A.profile || {}, o = (A.orders || []).find(x => x.order_number === num); if (!o) return;
    const row = i => `<tr><td>${esc(i.product_name)}</td><td class="r">${Number(i.quantity)}</td><td class="r">${moneyP(i.unit_price)}</td><td class="r">${moneyP(i.line_total)}</td></tr>`;
    const addr = [o.ship_line1, o.ship_city, o.ship_province, o.ship_postal].filter(Boolean).map(esc).join(", ");
    const line = (l, v) => `<tr><td colspan="3" class="r">${l}</td><td class="r">${v}</td></tr>`;
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Invoice ${esc(num)} | PSORI CURE</title>
<style>body{font:15px/1.5 Arial,Helvetica,sans-serif;color:#111;margin:0;padding:32px;max-width:760px;margin-inline:auto}h1{font:600 28px Georgia,serif;margin:0;letter-spacing:.04em}
.bar{height:3px;background:#c9a43a;margin:12px 0 22px}.top{display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap}.muted{color:#555}
table{width:100%;border-collapse:collapse;margin-top:20px}th,td{padding:9px 6px;border-bottom:1px solid #ddd;text-align:left}th{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:#555}.r{text-align:right}
.tot td{font-weight:700;border-bottom:0;font-size:16px}.foot{margin-top:28px;font-size:12px;color:#555}button{margin-top:24px;padding:10px 18px;background:#111;color:#e0bf55;border:0;border-radius:3px;font:inherit;cursor:pointer}
@media print{button{display:none}body{padding:0}}</style></head><body>
<div class="top"><div><h1>PSORI CURE</h1><div class="muted">Care for psoriasis-prone skin</div></div><div style="text-align:right"><strong>INVOICE</strong><br>${esc(num)}<br><span class="muted">${esc(fmtDate(o.created_at))}</span></div></div><div class="bar"></div>
<div class="top"><div><strong>Billed to</strong><br>${esc(o.ship_name || p.name || "")}<br>${esc(o.ship_phone || p.phone || "")}<br>${esc(p.email || A.email || "")}</div>
<div><strong>Delivery address</strong><br>${addr || '<span class="muted">As given when ordering</span>'}</div>
<div><strong>Payment</strong><br>${o.payment_status === "paid" ? "Paid" : o.payment_status === "refunded" ? "Refunded" : "Cash on delivery"}<br><span class="muted">Status: ${esc(statusLabel[o.status] || o.status)}</span></div></div>
<table><thead><tr><th>Product</th><th class="r">Qty</th><th class="r">Price</th><th class="r">Amount</th></tr></thead><tbody>${(o.items || []).map(row).join("")}
${line("Subtotal", moneyP(o.subtotal))}${Number(o.discount_total) ? line("Discount", "− " + moneyP(o.discount_total)) : ""}${line("Delivery", Number(o.shipping_fee) ? moneyP(o.shipping_fee) : "Free")}
<tr class="tot"><td colspan="3" class="r">Total</td><td class="r">${moneyP(o.total)}</td></tr></tbody></table>
<p class="foot">Thank you for shopping with PSORI CURE. Our products are skincare, not a medical treatment. This is a receipt for your order.</p>
<button id="pcPrint">Print or save as PDF</button></body></html>`;
    const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    const w = window.open(url, "_blank"); const wirePrint = (w) => { if (!w) return; const t = setInterval(() => { try { const b = w.document && w.document.getElementById("pcPrint"); if (b) { b.addEventListener("click", () => w.print()); clearInterval(t); } } catch (e) { clearInterval(t); } }, 100); setTimeout(() => clearInterval(t), 5000); };
    wirePrint(w);
    if (!w) toast("Please allow pop-ups to see your invoice.");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function reorder(num) {
    const o = ((window.PC_AUTH || {}).orders || []).find(x => x.order_number === num); if (!o) return;
    let added = 0, skipped = 0;
    for (const i of o.items || []) { const p = byId(i.product_id); if (p && p.stock !== 0) added += addToCart(p, Number(i.quantity)) ? 1 : 0; else skipped++; }
    closeModal();
    if (added) { openCart(true); toast(skipped ? "Added to your cart. Some products are not available now." : "The products from this order are in your cart."); }
    else toast("These products are not available right now.");
  }

  function exportData() {
    const A = window.PC_AUTH || {};
    const data = { exported_at: new Date().toISOString(), account: { email: (A.profile || {}).email || A.email, name: (A.profile || {}).name, phone: (A.profile || {}).phone },
      addresses: A.addresses || [], orders: A.orders || [], wishlist: wish(), settings: A.prefs || {} };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "psori-cure-my-data.json" });
    a.addEventListener("click", ev => ev.stopPropagation()); // keep the page-fade link handler from hijacking the download
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  function goSupport() {
    closeModal();
    const f = $("#contactForm"); if (!f) { location.href = "/#contact"; return; }
    const p = (window.PC_AUTH || {}).profile || {};
    [["name", p.name], ["phone", p.phone], ["email", p.email]].forEach(([k, v]) => { const el = f.elements[k]; if (el && v && !el.value) el.value = v; });
    f.scrollIntoView({ behavior: "smooth", block: "center" }); if (f.elements.message) f.elements.message.focus({ preventScroll: true });
  }

  document.addEventListener("click", async e => {
    const t = e.target.closest("[data-acct],[data-logout],[data-deladdr],[data-showwish],[data-dtab],[data-resend],[data-defaddr],[data-reorder],[data-invoice],[data-review],[data-req],[data-export],[data-cancel-del],[data-supportform],#acctOpen,#wishOpen");
    if (!t) return;
    if (t.id === "acctOpen") { if (window.PC_AUTH) await loadAccount(); accountView(); }
    if (t.id === "wishOpen" || "showwish" in t.dataset) wishView();
    if (t.dataset.acct) accountView(t.dataset.acct);
    if (t.dataset.dtab) accountView(t.dataset.dtab);
    if ("logout" in t.dataset) { try { await api("auth", { action: "logout" }); } catch (x) {} setSession(null); store.set(K.wish, []); updateHearts(); closeModal(); toast("You have logged out."); }
    if (t.dataset.deladdr) { try { await ensureToken(); await api("account", { action: "address.delete", id: t.dataset.deladdr }); await loadAccount(); accountView("addresses", "Address removed."); } catch (x) { toast(x.message); } }
    if (t.dataset.defaddr) { try { await ensureToken(); await api("account", { action: "address.default", id: t.dataset.defaddr }); await loadAccount(); accountView("addresses", "Default address updated."); } catch (x) { toast(x.message); } }
    if ("resend" in t.dataset) { try { const A = window.PC_AUTH || {}; const r = await api("auth", { action: "resend", email: (A.profile || {}).email || A.email }); toast(r.message); } catch (x) { toast(x.message); } }
    if (t.dataset.reorder) reorder(t.dataset.reorder);
    if (t.dataset.invoice) openInvoice(t.dataset.invoice);
    if (t.dataset.review) reviewView(t.dataset.review);
    if (t.dataset.req) requestView(t.dataset.req, t.dataset.num);
    if ("redeem" in t.dataset) { try { await ensureToken(); const r = await api("loyalty", { action: "redeem" }); await loadRewards("Your coupon code: " + r.code + " (PKR " + r.value + " off, one use). Enter it at checkout."); } catch (x) { toast(x.message); } }
    if ("export" in t.dataset) exportData();
    if ("supportform" in t.dataset) goSupport();
    if ("cancelDel" in t.dataset) { try { await ensureToken(); await api("account", { action: "account.delete_cancel" }); await loadAccount(); accountView("settings", "Your deletion request was cancelled."); } catch (x) { toast(x.message); } }
  });

  const forms = {
    async authForm(f, v) {
      const mode = f.dataset.mode;
      if (mode === "reset") { const r = await api("auth", { action: "reset", email: v("email") }); return accountView("login", r.message); }
      let r;
      if (mode === "signup") {
        r = await api("auth", { action: "signup", email: v("email"), password: v("password"), name: v("name"), phone: v("phone") });
        if (r.needs_confirmation) return accountView("login", r.message);
      } else r = await api("auth", { action: "login", email: v("email"), password: v("password") });
      setSession(r);
      await mergeAfterLogin();
      accountView("orders", r.profile_warning || (window.PC_AUTH && window.PC_AUTH.needs_profile ? "Please add your name and phone number." : "You are logged in."));
    },
    async profileForm(f, v) {
      await ensureToken(); await api("account", { action: "profile.save", name: v("name"), phone: v("phone") });
      await mergeAfterLogin(); accountView("orders", "Profile saved.");
    },
    async editProfileForm(f, v) {
      await ensureToken(); await api("account", { action: "profile.update", name: v("name"), phone: v("phone") });
      await loadAccount(); accountView("profile", "Profile updated.");
    },
    async pwForm(f, v) {
      if (v("next") === v("current")) throw new Error("Please choose a password that is different from your current one.");
      await ensureToken(); const r = await api("auth", { action: "password", current_password: v("current"), new_password: v("next") });
      accountView("profile", r.message);
    },
    async refForm(f, v) {
      await ensureToken(); const r = await api("loyalty", { action: "refer", code: v("code").toUpperCase() }); await loadRewards(r.message);
    },
    async newPwForm(f, v) {
      if (v("next") !== v("again")) throw new Error("The two passwords do not match.");
      await ensureToken(); await api("auth", { action: "password", recovery: true, new_password: v("next") });
      await mergeAfterLogin(); accountView("orders", "Your password has been changed. You are logged in.");
    },
    async addrForm(f, v) {
      await ensureToken();
      await api("account", { action: "address.add", label: v("label"), line1: v("line1"), city: v("city"), province: v("province"), postal_code: v("postal_code"), is_default: !!(f.elements.is_default && f.elements.is_default.checked) });
      await loadAccount(); accountView("addresses", "Address saved.");
    },
    async prefsForm(f) {
      const body = { action: "prefs.save" }; ["notify_order_updates", "notify_whatsapp", "notify_email", "notify_promotions", "marketing_consent", "anonymous_reviews"].forEach(k => { body[k] = !!f.elements[k].checked; });
      await ensureToken(); await api("account", body); await loadAccount(); accountView("settings", "Settings saved.");
    },
    async delForm(f, v) {
      if (!confirm("Send a request to delete your account?")) return;
      await ensureToken(); const r = await api("account", { action: "account.delete_request", reason: v("reason") });
      await loadAccount(); accountView("settings", r.message);
    },
    async requestForm(f, v) {
      if (v("kind") === "return" && v("reason").length < 5) throw new Error("Please tell us briefly why you want to return it.");
      await ensureToken(); const r = await api("order-request", { order_number: v("order_number"), kind: v("kind"), reason: v("reason") });
      await loadAccount(); accountView("orders", r.message);
    },
    async reviewForm(f, v) {
      if (v("body").length < 5) throw new Error("Please write a few words about the product.");
      const files = f.elements.photos && f.elements.photos.files && f.elements.photos.files.length ? f.elements.photos.files : null;
      const pics = files && window.PCExtras ? await window.PCExtras.photos(files) : [];
      await ensureToken(); const r = await api("reviews", { product_id: v("product_id"), rating: Number(v("rating")), title: v("title"), body: v("body"), photos: pics });
      accountView("orders", r.message || "Thank you! Your review will appear after our team checks it.");
    }
  };
  document.addEventListener("submit", async e => {
    const f = e.target, h = forms[f.id]; if (!h) return;
    e.preventDefault();
    const v = k => ((new FormData(f)).get(k) || "").toString().trim(), err = f.querySelector(".err"), btn = f.querySelector("[type=submit]");
    if (err) err.textContent = ""; if (btn) btn.disabled = true;
    try { await h(f, v); }
    catch (x) { if (err && document.body.contains(err)) err.textContent = x.message; else toast(x.message); }
    if (btn && document.body.contains(btn)) btn.disabled = false;
  });

  // Links from emails (confirm email, reset password) bring the login in the address after "#".
  function captureAuthLink() {
    if (!/[#&](access_token|error_code|error)=/.test(location.hash)) return null;
    const p = new URLSearchParams(location.hash.replace(/^#/, ""));
    history.replaceState(null, "", location.pathname + location.search);
    if (p.get("error") || p.get("error_code")) return { error: /expired|invalid/i.test(p.get("error_description") || p.get("error_code") || "") ? "This link has expired or was already used. Please request a new one." : "This link could not be used. Please try again." };
    if (!p.get("access_token")) return null;
    setSession({ access_token: p.get("access_token"), refresh_token: p.get("refresh_token") || "", expires_in: p.get("expires_in"), user: {} });
    return { type: p.get("type") || "" };
  }

  // ================= Wishlist =================
  const wish = () => store.get(K.wish, []).filter(id => typeof id === "string");
  function updateHearts() {
    const w = wish();
    document.querySelectorAll("[data-wish]").forEach(b => { const on = w.includes(b.dataset.wish); b.textContent = on ? "♥" : "♡"; b.setAttribute("aria-pressed", on); b.classList.toggle("on", on); });
    const c = $("#wishCount"); if (c) c.textContent = w.length;
  }
  async function toggleWish(id) {
    const w = wish(), on = w.includes(id), p = byId(id);
    store.set(K.wish, on ? w.filter(x => x !== id) : [id, ...w].slice(0, 50));
    updateHearts(); toast(p ? p.name + (on ? " removed from" : " saved to") + " your wishlist" : "Wishlist updated");
    if (window.PC_AUTH && window.PC_AUTH.profile && await ensureToken()) { try { await api("account", { action: on ? "wishlist.remove" : "wishlist.add", product_id: id }); } catch (e) {} }
    if (!modal.hidden && $("#wishList")) { if (modalKind === "dash") accountView(); else wishView(); }
  }
  function wishView() {
    openModal(`<h3 id="mTitle">My wishlist</h3>${wishListHTML()}
      ${window.PC_AUTH ? "" : '<p class="fine">Log in to keep your wishlist on all your devices.</p>'}`);
  }

  // ================= Recently viewed =================
  const recent = () => store.get(K.recent, []).filter(id => typeof id === "string");
  function addRecent(id) { store.set(K.recent, [id, ...recent().filter(x => x !== id)].slice(0, 8)); }
  function renderRecent(exclude) {
    const box = $("#recentBox"); if (!box) return;
    const items = recent().filter(id => id !== exclude).map(byId).filter(Boolean).slice(0, 4);
    const wrap = box.closest("[data-recent]") || box.parentElement;
    if (wrap) wrap.hidden = !items.length;
    box.innerHTML = items.map(cardHTML).join("");
    updateHearts(); updateCompare();
  }

  // ================= Comparison =================
  const cmp = () => store.get(K.cmp, []).filter(id => byId(id));
  const tray = document.createElement("div");
  tray.className = "ctray"; tray.hidden = true;
  tray.innerHTML = '<span id="cmpText"></span><button class="btn" data-cmpview>Compare</button><button class="link" data-cmpclear>Clear</button>';
  document.body.appendChild(tray);
  function updateCompare() {
    const c = cmp();
    document.querySelectorAll("[data-compare]").forEach(i => { i.checked = c.includes(i.dataset.compare); });
    tray.hidden = !c.length; $("#cmpText").textContent = c.length + " of " + MAX_COMPARE + " selected";
    document.body.classList.toggle("has-tray", !!c.length);
  }
  function compareView() {
    const items = cmp().map(byId);
    if (items.length < 2) return toast("Choose at least 2 products to compare.");
    const row = (label, f) => `<tr><th scope="row">${label}</th>${items.map(p => `<td>${f(p)}</td>`).join("")}</tr>`;
    openModal(`<h3 id="mTitle">Compare products</h3><div class="ctable"><table>
      <thead><tr><td></td>${items.map(p => `<th scope="col"><img src="${esc(p.image)}" alt=""><a href="/product/${esc(p.id)}">${esc(p.name)}</a></th>`).join("")}</tr></thead><tbody>
      ${row("Price", p => `<span class="price">${money(p.price)}</span>`)}
      ${row("Category", p => esc(p.category))}
      ${row("Availability", p => p.stock === 0 ? "Out of stock" : p.stock > 0 ? "In stock" : "Ask us on WhatsApp")}
      ${row("Ingredients", p => (p.ingredients || []).map(esc).join(", "))}
      ${row("How to use", p => esc(p.howTo || p.howToNote || "—"))}
      ${row("Precautions", p => esc(p.precautions || "—"))}
      ${row("", p => `<button class="btn" data-add="${esc(p.id)}" ${p.stock === 0 ? "disabled" : ""}>Add to cart</button>`)}
      </tbody></table></div>`);
  }
  document.addEventListener("change", e => {
    const i = e.target.closest("[data-compare]"); if (!i) return;
    let c = cmp();
    if (i.checked) { if (c.length >= MAX_COMPARE) { i.checked = false; return toast("You can compare up to " + MAX_COMPARE + " products."); } c = [...c, i.dataset.compare]; }
    else c = c.filter(x => x !== i.dataset.compare);
    store.set(K.cmp, c); updateCompare();
  });
  document.addEventListener("click", e => {
    const w = e.target.closest("[data-wish]"); if (w) { e.preventDefault(); toggleWish(w.dataset.wish); }
    if (e.target.closest("[data-cmpview]")) compareView();
    if (e.target.closest("[data-cmpclear]")) { store.set(K.cmp, []); updateCompare(); }
    const bb = e.target.closest("[data-bundle]"); if (bb) addBundle(bb.dataset.bundle);
  });

  // ================= Bundles =================
  let BUNDLES = [];
  const bundlesReady = fetch("/api/bundles").then(r => r.ok ? r.json() : []).then(l => { BUNDLES = Array.isArray(l) ? l : []; }).catch(() => {});
  const bundleHTML = b => `<article class="bundle"><h3>${esc(b.name)}</h3>${b.description ? `<p class="fine">${esc(b.description)}</p>` : ""}
    <ul>${b.items.map(i => `<li>${i.quantity} × <a href="/product/${esc(i.product_id)}">${esc(i.name)}</a></li>`).join("")}</ul>
    <p><s class="fine">${money(b.normal_price)}</s> <span class="price">${money(b.bundle_price)}</span> <span class="tag in">Save ${money(b.saving)}</span></p>
    <button class="btn" data-bundle="${esc(b.slug)}">Add bundle to cart</button></article>`;
  function renderBundles(productId) {
    const box = $("#bundleBox"); if (!box) return;
    const list = productId ? BUNDLES.filter(b => b.items.some(i => i.product_id === productId)) : BUNDLES;
    const wrap = box.closest("[data-bundles]") || box.parentElement;
    if (wrap) wrap.hidden = !list.length;
    box.innerHTML = list.map(bundleHTML).join("");
  }
  function addBundle(slug) {
    const b = BUNDLES.find(x => x.slug === slug); if (!b) return;
    let all = true;
    for (const i of b.items) { const p = byId(i.product_id); if (!p || addToCart(p, i.quantity) < i.quantity) all = false; }
    toast(all ? b.name + " added. Your saving is applied at checkout." : "Some items could not be added (stock or the 20-per-product limit).");
    openCart(true);
  }

  // ================= Search, filters and sorting (shop section) =================
  const state = { q: "", category: "", min: "", max: "", stock: false, sort: "featured", ai: null };
  const norm = s => String(s || "").toLowerCase();
  function matches(p) {
    if (state.category && p.category !== state.category) return false;
    if (state.min !== "" && p.price < Number(state.min)) return false;
    if (state.max !== "" && p.price > Number(state.max)) return false;
    if (state.stock && p.stock === 0) return false;
    if (state.q) {
      const hay = norm([p.name, p.category, p.description, (p.ingredients || []).join(" "), p.howTo].join(" "));
      if (norm(state.q).split(/\s+/).filter(Boolean).every(w => hay.includes(w))) return true;
      return wordIds(state.q).includes(p.id); // the same need in Urdu, Roman Urdu, Chinese and other languages
    }
    return true;
  }
  // Words for each need in other languages, so the search box understands more than English.
  // tok = whole words, sub = text that may be part of a longer word (also used for languages written without spaces).
  const WORDS = [
    { ids: ["soaking-solution", "psoriolio"], tok: ["kharish", "khujli", "kharash", "خارش", "کھجلی", "prurito", "picazón", "picazon", "comezón", "comezon", "juckreiz", "kaşıntı", "kasinti", "حكة", "зуд", "démangeaison", "demangeaison"], sub: ["itch", "痒", "prurit", "picaz", "juck"] },
    { ids: ["psoriolio"], tok: ["baal", "balon", "بال", "سر", "capelli", "cuero", "cheveux", "haare", "kopfhaut", "saç", "شعر", "волосы", "волос"], sub: ["scalp", "hair", "dandruff", "头皮", "头发", "头屑", "cuoio", "chevelu", "فروة"] },
    { ids: ["psoriolio", "naval-oil", "soaking-solution"], tok: ["khushk", "khushki", "خشک", "خشکی", "secca", "seca", "sèche", "seche", "trocken", "kuru", "جاف", "сухая", "сухой", "сухость"], sub: ["dry", "干燥", "皮肤干", "粗糙"] },
    { ids: ["soaking-solution"], tok: ["nahana", "nahane", "nahan", "نہانا", "نہانے", "باتھ", "غسل", "bagno", "baño", "bano", "bain", "banyo", "حمام", "ванна", "ванны", "купание"], sub: ["bath", "soak", "洗澡", "泡澡", "沐浴", "浸泡"] },
    { ids: ["fullers-earth"], tok: ["chehra", "chehre", "daane", "dane", "چہرہ", "چہرے", "دانے", "ملتانی", "مٹی", "ماسک", "viso", "maschera", "cara", "máscara", "mascara", "visage", "masque", "gesicht", "maske", "yüz", "وجه", "قناع", "лицо", "маска"], sub: ["face", "acne", "pimple", "mask", "multani", "脸", "面部", "面膜", "痘", "粉刺"] },
    { ids: ["naval-oil"], tok: ["naaf", "nabhi", "ناف", "ombelico", "ombligo", "nombril", "nabel", "göbek", "gobek", "سرة", "пупок"], sub: ["navel", "naval", "肚脐"] },
    { ids: ["naval-oil", "psoriolio"], tok: ["tel", "تیل", "olio", "aceite", "huile", "yağ", "زيت", "масло"], sub: ["oil", "油"] },
    { ids: ["psoriolio", "soaking-solution"], tok: ["jild", "جلد", "badan", "بدن", "corpo", "cuerpo", "corps", "körper", "vücut", "جسم", "тело"], sub: ["body", "身体", "全身", "皮肤"] }
  ];
  let wordQ = "", wordCache = [];
  function wordIds(q) {
    if (q === wordQ) return wordCache;
    const t = norm(q), tokens = t.split(/[\s,.;:!?()"'،؟]+/).filter(Boolean), out = [];
    WORDS.forEach(w => { if (w.tok.some(x => tokens.includes(x)) || w.sub.some(x => t.includes(x))) w.ids.forEach(id => { if (!out.includes(id)) out.push(id); }); });
    wordQ = q; wordCache = out; return out;
  }
  const sorters = { featured: () => 0, "price-asc": (a, b) => a.price - b.price, "price-desc": (a, b) => b.price - a.price,
    name: (a, b) => a.name.localeCompare(b.name), stock: (a, b) => (a.stock === 0) - (b.stock === 0) };
  function render(opts) {
    if (opts && "category" in opts) { state.category = opts.category; state.ai = null; const s = $("#fCat"); if (s) s.value = state.category; }
    const box = $("#products"); if (!box) return;
    fillCategories();
    let list, reasons = {};
    if (state.ai) { list = state.ai.results.map(r => byId(r.id)).filter(Boolean); state.ai.results.forEach(r => reasons[r.id] = r.reason); }
    else list = PRODUCTS.filter(matches).sort(sorters[state.sort] || sorters.featured);
    box.innerHTML = list.length ? list.map(p => reasons[p.id] ? cardHTML(p).replace('<label class="cmp">', `<p class="why-ai">${esc(reasons[p.id])}</p><label class="cmp">`) : cardHTML(p)).join("")
      : `<div class="empty">${state.ai ? esc(state.ai.message || "No matching products.") : "No products match your filters."} <button class="link" data-freset>Show all products</button></div>`;
    const info = $("#resultCount");
    if (info) info.innerHTML = state.ai ? `${esc(state.ai.label)} <button class="link" data-freset>Clear</button>` : (list.length === PRODUCTS.length ? "" : `${list.length} of ${PRODUCTS.length} products <button class="link" data-freset>Clear filters</button>`);
    updateHearts(); updateCompare();
  }
  let catsFilled = false;
  function fillCategories() {
    const s = $("#fCat"); if (!s || (catsFilled && s.options.length > 1)) return;
    const cats = [...new Set(PRODUCTS.map(p => p.category).filter(Boolean))];
    s.innerHTML = '<option value="">All categories</option>' + cats.map(c => `<option>${esc(c)}</option>`).join("");
    s.value = state.category; catsFilled = true;
  }
  function resetFilters() {
    Object.assign(state, { q: "", category: "", min: "", max: "", stock: false, sort: "featured", ai: null });
    [["#q", ""], ["#fCat", ""], ["#fMin", ""], ["#fMax", ""], ["#fSort", "featured"]].forEach(([s, v]) => { const el = $(s); if (el) el.value = v; });
    const st = $("#fStock"); if (st) st.checked = false;
    render();
  }
  const bind = (sel, ev, fn) => { const el = $(sel); if (el) el.addEventListener(ev, fn); };
  { const q = $("#q"); if (q) q.placeholder = "Search, e.g. itchy scalp, bath, خارش, kharish, 痒"; }
  bind("#q", "input", e => { state.q = e.target.value.trim(); state.ai = null; render(); });
  bind("#q", "keydown", e => { if (e.key === "Enter") { e.preventDefault(); smartSearch(); } });
  bind("#fCat", "change", e => { state.category = e.target.value; state.ai = null; render(); });
  bind("#fMin", "input", e => { state.min = e.target.value; state.ai = null; render(); });
  bind("#fMax", "input", e => { state.max = e.target.value; state.ai = null; render(); });
  bind("#fStock", "change", e => { state.stock = e.target.checked; state.ai = null; render(); });
  bind("#fSort", "change", e => { state.sort = e.target.value; state.ai = null; render(); });
  document.addEventListener("click", e => { if (e.target.closest("[data-freset]")) resetFilters(); });

  // ================= AI search: words and photos =================
  async function smartSearch() {
    const q = (($("#q") || {}).value || "").trim();
    if (q.length < 2) return toast("Type what you are looking for, e.g. \"something for an itchy scalp\".");
    const btn = $("#aiSearchBtn"); if (btn) { btn.disabled = true; btn.textContent = "Searching…"; }
    try {
      const r = await api("ai-search", { query: q });
      state.ai = { results: r.results || [], message: r.message, label: `${r.mode === "ai" ? "Smart search" : "Search"} results for “${q}”${r.message && r.results.length ? ": " + r.message : ""}` };
      render(); $("#shop").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) { toast(e.message); }
    if (btn) { btn.disabled = false; btn.textContent = "Smart search"; }
  }
  bind("#aiSearchBtn", "click", smartSearch);
  function resize(file) {
    return new Promise((resolve, reject) => {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return reject(new Error("Please choose a JPG, PNG or WebP photo."));
      if (file.size > 15 * 1024 * 1024) return reject(new Error("This photo is too large."));
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const s = Math.min(1, 1024 / Math.max(img.width, img.height)), c = document.createElement("canvas");
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = () => reject(new Error("This photo could not be opened."));
      img.src = url;
    });
  }
  bind("#photoIn", "change", async e => {
    const file = e.target.files && e.target.files[0]; e.target.value = "";
    if (!file) return;
    const lbl = $("#photoBtn"); if (lbl) lbl.classList.add("busy");
    toast("Looking at your photo…");
    try {
      const image = await resize(file);
      const r = await api("ai-search", { image });
      state.ai = { results: r.results || [], message: r.message, label: "Photo search results" + (r.message ? ": " + r.message : "") };
      render(); $("#shop").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (x) { toast(x.message); }
    if (lbl) lbl.classList.remove("busy");
  });
  // show the photo button only when the AI key is set up on the server
  fetch("/api/ai-search").then(r => r.ok ? r.json() : {}).then(s => { const b = $("#photoBtn"); if (b && s.ai) b.hidden = false; }).catch(() => {});

  // ================= Start =================
  window.Shop = { render, renderRecent, renderBundles, addRecent, updateHearts, updateCompare, bundlesReady, openModal, closeModal };
  const emailLink = captureAuthLink();
  updateHeader(); updateHearts();
  productsReady.then(async () => {
    renderRecent(); updateCompare();
    if (emailLink && emailLink.error) return accountView("login", emailLink.error);
    if (emailLink && emailLink.type === "recovery") { await loadAccount(); return newPasswordView(); }
    if (session) await mergeAfterLogin();
    if (emailLink) accountView("orders", "Your email is confirmed. You are logged in.");
  });
  bundlesReady.then(() => { if ($("#bundleBox") && !document.body.classList.contains("pp")) renderBundles(); });
})();
