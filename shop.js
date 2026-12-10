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
  let lastFocus = null;
  function openModal(html) {
    lastFocus = document.activeElement;
    $("#mBody").innerHTML = html; modal.hidden = false; document.body.classList.add("noscroll");
    const f = modal.querySelector("input,button:not(.mclose),a"); (f || modal.querySelector(".mclose")).focus();
  }
  function closeModal() { modal.hidden = true; document.body.classList.remove("noscroll"); if (lastFocus) lastFocus.focus(); }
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
      Object.assign(window.PC_AUTH, { profile: a.customer, addresses: a.addresses || [], orders: a.orders || [], needs_profile: !!a.needs_profile, serverCart: a.cart || [], serverWish: a.wishlist || [] });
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

  const statusLabel = { pending: "Received", confirmed: "Confirmed", packed: "Packed", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled", returned: "Returned" };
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
    const p = A.profile || {}, orders = A.orders || [], addr = A.addresses || [];
    openModal(`<h3 id="mTitle">Hello, ${esc((p.name || "").split(" ")[0] || "there")}</h3>
      ${note ? `<p class="note">${esc(note)}</p>` : ""}
      <p class="fine">${esc(p.email || A.email || "")} · ${esc(p.phone || "")}</p>
      <h4>My orders</h4>
      ${orders.length ? `<div class="olist">${orders.map(o => `<div class="orow"><div><strong>${esc(o.order_number)}</strong><span class="fine">${new Date(o.created_at).toLocaleDateString("en-PK")} · ${(o.items || []).map(i => esc(i.product_name) + " × " + i.quantity).join(", ")}</span></div>
        <div class="end"><span class="tag">${esc(statusLabel[o.status] || o.status)}</span><span class="price">${money(o.total)}</span></div></div>`).join("")}</div>` : '<p class="fine">No orders yet.</p>'}
      <h4>Saved addresses</h4>
      ${addr.map(a => `<div class="orow"><span>${esc(a.line1)}, ${esc(a.city)}${a.is_default ? ' <span class="tag">Default</span>' : ""}</span><button class="link" data-deladdr="${esc(a.id)}">Remove</button></div>`).join("") || '<p class="fine">No saved address yet.</p>'}
      <form id="addrForm" class="form" novalidate><div class="two"><label>Address<input name="line1" maxlength="200" placeholder="House, street, area"></label><label>City<input name="city" maxlength="80"></label></div>
      <p class="err" id="addrErr" role="alert"></p><button class="btn ghost" type="submit">Save address</button></form>
      <div class="row" style="justify-content:space-between;margin-top:1rem"><button class="btn ghost" data-showwish>My wishlist</button><button class="link" data-logout>Log out</button></div>`);
  }
  document.addEventListener("click", async e => {
    const t = e.target.closest("[data-acct],[data-logout],[data-deladdr],[data-showwish],#acctOpen,#wishOpen");
    if (!t) return;
    if (t.id === "acctOpen") { if (window.PC_AUTH) await loadAccount(); accountView(); }
    if (t.id === "wishOpen" || "showwish" in t.dataset) wishView();
    if (t.dataset.acct) accountView(t.dataset.acct);
    if ("logout" in t.dataset) { try { await api("auth", { action: "logout" }); } catch (x) {} setSession(null); store.set(K.wish, []); updateHearts(); closeModal(); toast("You have logged out."); }
    if (t.dataset.deladdr) { try { await ensureToken(); await api("account", { action: "address.delete", id: t.dataset.deladdr }); await loadAccount(); accountView(); } catch (x) { toast(x.message); } }
  });
  document.addEventListener("submit", async e => {
    const f = e.target; if (!["authForm", "profileForm", "addrForm"].includes(f.id)) return;
    e.preventDefault();
    const v = k => ((new FormData(f)).get(k) || "").toString().trim(), err = f.querySelector(".err"), btn = f.querySelector("[type=submit]");
    err.textContent = ""; btn.disabled = true;
    try {
      if (f.id === "authForm") {
        const mode = f.dataset.mode;
        if (mode === "reset") { const r = await api("auth", { action: "reset", email: v("email") }); return accountView("login", r.message); }
        if (mode === "signup") {
          const r = await api("auth", { action: "signup", email: v("email"), password: v("password"), name: v("name"), phone: v("phone") });
          if (r.needs_confirmation) return accountView("login", r.message);
          setSession(r); var warning = r.profile_warning;
        } else { const r = await api("auth", { action: "login", email: v("email"), password: v("password") }); setSession(r); warning = r.profile_warning; }
        await mergeAfterLogin();
        accountView(undefined, warning || (window.PC_AUTH && window.PC_AUTH.needs_profile ? "Please add your name and phone number." : "You are logged in."));
      } else if (f.id === "profileForm") {
        await ensureToken(); await api("account", { action: "profile.save", name: v("name"), phone: v("phone") });
        await mergeAfterLogin(); accountView(undefined, "Profile saved.");
      } else {
        await ensureToken(); await api("account", { action: "address.add", line1: v("line1"), city: v("city") });
        await loadAccount(); accountView(undefined, "Address saved.");
      }
    } catch (x) { err.textContent = x.message; }
    btn.disabled = false;
  });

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
    if (!modal.hidden && $("#wishList")) wishView();
  }
  function wishView() {
    const items = wish().map(byId).filter(Boolean);
    openModal(`<h3 id="mTitle">My wishlist</h3>${items.length ? `<div id="wishList" class="olist">${items.map(p => `<div class="orow"><a class="thumb" href="product.html?id=${esc(p.id)}"><img src="${esc(p.image)}" alt=""></a>
      <div><strong>${esc(p.name)}</strong><span class="price">${money(p.price)}</span> ${availHTML(p)}</div>
      <div class="end"><button class="btn" data-add="${esc(p.id)}" ${p.stock === 0 ? "disabled" : ""}>Add to cart</button><button class="link" data-wish="${esc(p.id)}">Remove</button></div></div>`).join("")}</div>`
      : '<div id="wishList"><p class="fine">Your wishlist is empty. Tap ♡ on any product to save it here.</p></div>'}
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
      <thead><tr><td></td>${items.map(p => `<th scope="col"><img src="${esc(p.image)}" alt=""><a href="product.html?id=${esc(p.id)}">${esc(p.name)}</a></th>`).join("")}</tr></thead><tbody>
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
    <ul>${b.items.map(i => `<li>${i.quantity} × <a href="product.html?id=${esc(i.product_id)}">${esc(i.name)}</a></li>`).join("")}</ul>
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
      return norm(state.q).split(/\s+/).filter(Boolean).every(w => hay.includes(w));
    }
    return true;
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
  updateHeader(); updateHearts();
  productsReady.then(() => { renderRecent(); updateCompare(); if (session) mergeAfterLogin(); });
  bundlesReady.then(() => { if ($("#bundleBox") && !document.body.classList.contains("pp")) renderBundles(); });
})();
