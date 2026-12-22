// ===== Settings: edit these =====
let WHATSAPP_NUMBER = "923701242646"; // starting value only; the live number comes from the admin page (WhatsApp settings)
let WA_ON = true, WA_GREETING = "Hello PSORI CURE! I would like to know more about your skincare products.", WA_FALLBACK = "";
const REVIEWS = []; // filled from the database (approved reviews only)
const MAX_QTY = 20; // most of one product per order (the server uses the same limit)
// ================================
const $ = s => document.querySelector(s);
const moneyP = n => "PKR " + Number(n).toLocaleString("en-PK", { maximumFractionDigits: 2 }); // always PKR (what the customer is charged)
// Display currency: prices are always stored and charged in PKR; other currencies are shown at the latest exchange rate.
const FXS = { code: "PKR", rates: { PKR: 1 }, updated: "", source: "" };
const CUR_LIST = ["PKR", "USD", "EUR", "GBP", "AED", "SAR", "CAD", "AUD"];
const money = n => { const v = Number(n), r = FXS.rates[FXS.code];
  return FXS.code === "PKR" || !r ? moneyP(v) : FXS.code + " " + (v * r).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
// ===== Order timeline (shared by the Track page and My account) =====
const PC_STAGES = [["pending", "Order Placed"], ["confirmed", "Order Confirmed"], ["processing", "Processing"], ["shipped", "Shipped"], ["in_transit", "In Transit"], ["out_for_delivery", "Out for Delivery"], ["delivered", "Delivered"]];
const PC_LABEL = { pending: "Order Placed", confirmed: "Order Confirmed", processing: "Processing", packed: "Processing", shipped: "Shipped", in_transit: "In Transit", out_for_delivery: "Out for Delivery", delivered: "Delivered", cancelled: "Cancelled", returned: "Returned or Refunded" };
const pcWhen = d => { const x = new Date(d); return isNaN(x) ? "" : x.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }); };
function pcTimeline(o) {
  const at = {};
  (o.timeline || o.events || []).forEach(e => { const k = e.status === "packed" ? "processing" : e.status; if (!at[k]) at[k] = e.created_at; });
  if (!at.pending && o.created_at) at.pending = o.created_at;
  const cur = o.status === "packed" ? "processing" : o.status, ended = cur === "cancelled" || cur === "returned";
  let reached = PC_STAGES.findIndex(x => x[0] === cur);
  if (ended) { reached = 0; PC_STAGES.forEach((x, i) => { if (at[x[0]]) reached = i; }); }
  const items = PC_STAGES.slice(0, ended ? reached + 1 : PC_STAGES.length).map((x, i) => {
    const cls = ended || i < reached ? "done" : i === reached ? (cur === "delivered" ? "done" : "now") : "todo";
    return `<li class="${cls}"><b>${esc(x[1])}</b><small>${at[x[0]] ? esc(pcWhen(at[x[0]])) : cls === "todo" ? "Not yet" : ""}</small></li>`;
  });
  if (ended) items.push(`<li class="end"><b>${esc(PC_LABEL[cur])}</b><small>${at[cur] ? esc(pcWhen(at[cur])) : ""}</small></li>`);
  return `<ol class="tl" aria-label="Order progress">${items.join("")}</ol>`;
}
function pcRequestNote(r) {
  if (!r) return "";
  const what = r.kind === "cancel" ? "Cancellation request" : "Return request";
  const st = { pending: "waiting for our team", approved: "approved", refunded: "approved and refunded", rejected: "not approved" }[r.status] || r.status;
  return `<p class="fine">${what}: ${esc(st)}.</p>`;
}

const stars = n => "★★★★★".slice(0, n) + "☆☆☆☆☆".slice(0, 5 - n);
const wa = (text) => "https://wa.me/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent(text);
// Order help buttons. The message holds only the order number: never phone, address or payment details.
const WA_TOPICS = [["Order status", "I would like an update on my order"], ["Payment", "I have a question about payment for my order"], ["Shipping", "I have a question about shipping for my order"],
  ["Delivery help", "I need help with the delivery of my order"], ["Returns and refunds", "I would like help with a return or refund for my order"], ["Product information", "I would like more information about the products in my order"]];
function waHelp(orderNo) {
  if (!WA_ON) return `<p class="fine">WhatsApp support is not available right now. Please use the <a href="/#contact">contact form</a>${WA_FALLBACK ? " or email " + esc(WA_FALLBACK) : ""}.</p>`;
  return `<div class="wahelp" aria-label="Get help on WhatsApp">${WA_TOPICS.map(t => `<a class="chip" target="_blank" rel="noopener" href="${wa("Hello PSORI CURE! " + t[1] + (orderNo ? " (order " + orderNo + ")" : "") + ".")}">${t[0]}</a>`).join("")}</div>
    <p class="fine">Please do not send card or payment details on WhatsApp. WhatsApp not opening? <a href="/#contact">Use our contact form</a>.</p>`;
}
// Loads the live WhatsApp settings (number, on/off, greeting) and refreshes every WhatsApp link on the page
function pcApplyWa() {
  document.querySelectorAll("#waFab,#waLink,#aiWa").forEach(el => {
    el.hidden = !WA_ON && el.id === "waFab"; el.href = WA_ON ? wa(WA_GREETING) : "/#contact";
    if (el.id !== "waFab") { el.textContent = WA_ON ? (el.id === "aiWa" ? "Open WhatsApp" : "Chat on WhatsApp") : "Use our contact form"; if (!WA_ON) el.removeAttribute("target"); else el.target = "_blank"; }
  });
  document.querySelectorAll("[data-wa-ask]").forEach(el => {
    el.hidden = !WA_ON;
    el.href = wa("Hello PSORI CURE! I am interested in " + el.dataset.waAsk + " (" + el.dataset.waPrice + "). Product page: " + el.dataset.waUrl + " Please share more details.");
  });
  window.dispatchEvent(new Event("wa:ready"));
}
// Website content set by the owner in the admin page (plain text only; written with textContent so it cannot inject code)
function pcApplyContent(c) {
  if (!c) return;
  try {
    if (c.announcement && !document.getElementById("pcAnn")) { const a = document.createElement("div"); a.id = "pcAnn"; a.setAttribute("role", "status"); a.textContent = c.announcement; a.style.cssText = "background:#d4b349;color:#050807;text-align:center;padding:.45rem 1rem;font:600 .85rem Arial,sans-serif"; document.body.insertBefore(a, document.body.firstChild); }
    const t = document.querySelector("[data-hero-title]"), x = document.querySelector("[data-hero-text]");
    if (t && c.hero_title) t.textContent = c.hero_title; if (x && c.hero_text) x.textContent = c.hero_text;
  } catch (e) {}
}
window.waReady = fetch("/api/site-config").then(r => r.ok ? r.json() : null).then(c => {
  if (c) { WA_ON = c.wa_enabled !== false; if (/^[1-9]\d{9,14}$/.test(c.wa_number || "")) WHATSAPP_NUMBER = c.wa_number; if (c.wa_greeting) WA_GREETING = c.wa_greeting; WA_FALLBACK = c.fallback_email || ""; pcApplyContent(c.content); pcAnalytics(c.ga_id); }
}).catch(() => {}).then(pcApplyWa);

// Phase 12: logo fallback (no inline handler, so the strict security policy can stay on)
document.querySelectorAll("img[data-logo]").forEach(img => {
  const fb = () => { const s = document.createElement("span"); s.className = "wordmark"; s.textContent = "PSORI CURE"; img.replaceWith(s); };
  if (img.complete && !img.naturalWidth) fb(); else img.addEventListener("error", fb, { once: true });
});
// Phase 12: Google Analytics is OFF unless the owner sets GA_MEASUREMENT_ID, and even then it loads only after the visitor says yes.
function pcAnalytics(id) {
  if (!/^G-[A-Z0-9]{6,14}$/.test(id || "")) return;
  let choice = null; try { choice = localStorage.getItem("pc_analytics"); } catch (e) {}
  const load = () => {
    if (document.getElementById("pcGa")) return;
    window.dataLayer = window.dataLayer || []; window.gtag = function () { window.dataLayer.push(arguments); };
    gtag("js", new Date()); gtag("config", id, { anonymize_ip: true });
    const s = document.createElement("script"); s.id = "pcGa"; s.async = true; s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(id); document.head.appendChild(s);
  };
  if (choice === "yes") return load();
  if (choice === "no" || navigator.doNotTrack === "1") return;
  const b = document.createElement("div"); b.id = "pcConsent"; b.setAttribute("role", "dialog"); b.setAttribute("aria-label", "Analytics choice");
  b.innerHTML = '<span>We would like to use anonymous visit statistics (Google Analytics) to improve the shop. Is that OK?</span><div class="r"><button class="btn" data-a="yes">Yes, that is OK</button><button class="btn ghost" data-a="no">No thanks</button></div>';
  b.addEventListener("click", e => { const a = e.target.dataset && e.target.dataset.a; if (!a) return; try { localStorage.setItem("pc_analytics", a); } catch (x) {} b.remove(); if (a === "yes") load(); });
  document.body.appendChild(b);
}
const store = { get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
                set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };

// Cart lines: {id, name, price, qty}. Only ids and quantities are sent to the server; prices are always checked there.
const cleanCart = list => (Array.isArray(list) ? list : []).filter(i => i && typeof i.id === "string")
  .map(i => ({ id: i.id, name: String(i.name || ""), price: Number(i.price) || 0, qty: Math.min(MAX_QTY, Math.max(1, Math.floor(Number(i.qty) || 1))) }));
let cart = cleanCart(store.get("pc_cart", []));
let coupon = String(store.get("pc_coupon", "") || "");
function save(){ store.set("pc_cart", cart); store.set("pc_coupon", coupon); window.dispatchEvent(new Event("cart:changed")); }

function toast(msg){ const t=$("#toast"); if(!t) return; t.textContent=msg; t.classList.add("show"); clearTimeout(toast.t); toast.t=setTimeout(()=>t.classList.remove("show"),2400); }

// Calls our own /api. If the customer is logged in (shop.js), their login is sent along.
async function api(path, body, method) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (window.PC_AUTH && window.PC_AUTH.token) headers.Authorization = "Bearer " + window.PC_AUTH.token;
  let res, data = {};
  try { res = await fetch("/api/" + path, { method: method || (body === undefined ? "GET" : "POST"), headers, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch (e) { throw new Error("Please check your internet connection and try again."); }
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) { const err = new Error((data && data.error) || "Something went wrong. Please try again."); err.status = res.status; throw err; }
  return data;
}

// ===== Products: from the database; products.js is only a backup if the server cannot be reached =====
let liveCatalogue = false;
const productsReady = fetch("/api/products").then(r => r.ok ? r.json() : Promise.reject()).then(list => {
  if (!Array.isArray(list) || !list.length) return;
  const mapped = list.map(p => ({ id: p.id, name: p.name, price: Number(p.price), currency: p.currency, category: p.category,
    image: pcImg(p.image), images: p.images || [], stock: p.inStock == null ? null : (p.inStock ? 1 : 0),
    description: p.description, ingredients: p.ingredients || [], howTo: p.howTo, howToNote: p.howToNote, precautions: p.precautions }));
  PRODUCTS.splice(0, PRODUCTS.length, ...mapped); liveCatalogue = true;
}).catch(() => {}).then(syncCartWithCatalogue);

// keep cart names and prices in step with the shop, and drop products that are no longer sold
function syncCartWithCatalogue(){
  const before = cart.length;
  cart = cart.filter(i => PRODUCTS.some(p => p.id === i.id)).map(i => { const p = PRODUCTS.find(x => x.id === i.id); return { ...i, name: p.name, price: p.price }; });
  if (cart.length < before) toast("A product in your cart is no longer available and was removed.");
  save(); renderCart();
}
const reviewsReady = fetch("/api/reviews").then(r => r.ok ? r.json() : []).then(list => {
  REVIEWS.splice(0, REVIEWS.length, ...list.map(r => ({ productId: r.product_id, name: r.name, text: r.body, title: r.title, rating: r.rating, verified: r.verified_purchase, photos: Array.isArray(r.photos) ? r.photos : [] })));
}).catch(() => {});

const availHTML = p => p.stock === 0 ? '<span class="tag out">Out of stock</span>' : (p.stock > 0 ? '<span class="tag in">In stock</span>' : "");
// Product photo addresses always start with "/" (or are full https addresses), so they work from any page address such as /product/naval-oil
function pcImg(u) { u = String(u || ""); return !u || /^(https?:)?\/\//.test(u) || u.startsWith("/") ? u : "/" + u; }
const cardHTML = p => `<article class="card" data-card="${esc(p.id)}"><a class="ph" href="/product/${esc(p.id)}"><img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy"></a>
    <button class="wish" data-wish="${esc(p.id)}" aria-label="Save ${esc(p.name)} to wishlist" aria-pressed="false">♡</button>
    <div class="b"><span class="cat">${esc(p.category)} ${availHTML(p)}</span><h3><a href="/product/${esc(p.id)}">${esc(p.name)}</a></h3><span class="price">${money(p.price)}</span>
    <button class="btn" data-add="${esc(p.id)}" ${p.stock === 0 ? "disabled" : ""}>${p.stock === 0 ? "Out of stock" : "Add to cart"}</button>
    <label class="cmp"><input type="checkbox" data-compare="${esc(p.id)}"> Compare</label></div></article>`;
const reviewHTML = r => `<article class="card"><div class="b"><span class="stars" aria-label="${r.rating} out of 5">${stars(r.rating || 5)}</span>${r.title ? "<h3>" + esc(r.title) + "</h3>" : ""}<p>${esc(r.text)}</p>${(r.photos || []).filter(u => /^data:image\/jpeg;base64,/.test(u)).map(u => `<img class="rvph" src="${u}" alt="Photo from the customer" loading="lazy">`).join("")}<span class="price">${esc(r.name)}${r.verified ? ' <small class="verified">Verified purchase</small>' : ""}</span></div></article>`;

function renderProducts(category){
  if (window.Shop) return Shop.render(category === undefined ? undefined : { category: category || "" });
  const box = $("#products"); if(!box) return;
  box.innerHTML = (category ? PRODUCTS.filter(p => p.category === category) : PRODUCTS).map(cardHTML).join("");
}
function renderReviews(){
  const rb=$("#reviews"); if(!rb) return;
  rb.innerHTML = REVIEWS.length ? REVIEWS.slice(0, 6).map(reviewHTML).join("") : `<div class="empty">Reviews from real customers will appear here.</div>`;
}

// ===== Cart, checkout and order success (all inside the cart drawer) =====
let view = "cart", quote = null, quoteErr = "", lastOrder = null;
let SHIP = { online_payments: false, countries: [{ code: "PK", name: "Pakistan" }], cities: [] };
let dest = Object.assign({ country: "PK", city: "" }, store.get("pc_dest", {}));
const fxNote = () => FXS.code !== "PKR" && FXS.rates[FXS.code]
  ? `<p class="fine">Prices in ${FXS.code} are estimates at today's exchange rate${FXS.updated ? " (updated " + esc(FXS.updated) + ")" : ""}. You are charged in PKR.</p>` : "";
const count = () => cart.reduce((s,i)=>s+i.qty,0);

function totalsHTML(){
  if (quoteErr) return `<div class="sum"><p class="err">${esc(quoteErr)}</p></div>`;
  if (!quote) return `<div class="sum"><p class="fine">Checking today's prices…</p></div>`;
  const q = quote;
  return `<div class="sum">
    <div><span>Subtotal</span><span>${money(q.subtotal)}</span></div>
    ${Number(q.bundle_discount) ? `<div class="disc"><span>Bundle savings${(q.bundles||[]).length ? " (" + esc(q.bundles.map(b => b.name).join(", ")) + ")" : ""}</span><span>− ${money(q.bundle_discount)}</span></div>` : ""}
    ${Number(q.discount) ? `<div class="disc"><span>Coupon (${esc(q.coupon_code)})</span><span>− ${money(q.discount)}</span></div>` : ""}
    <div><span>Delivery${q.est_delivery ? ` <small class="fine">· ${esc(q.est_delivery)}</small>` : ""}</span><span>${q.shipping_error ? "—" : Number(q.shipping_fee) ? money(q.shipping_fee) : "Free"}</span></div>
    ${Number(q.tax) ? `<div><span>${esc(q.tax_label || "Tax")}</span><span>${money(q.tax)}</span></div>` : ""}
    <div class="grand"><span>Total</span><span>${money(q.total)}</span></div></div>
    ${q.shipping_error ? `<p class="err">${esc(q.shipping_error)}</p>` : ""}
    ${Number(q.away_from_free) > 0 ? `<p class="fine">Add ${money(q.away_from_free)} more for free delivery.</p>` : ""}
    ${q.customs_note ? `<p class="fine"><strong>Customs and import duties:</strong> ${esc(q.customs_note)}</p>` : ""}
    ${q.restriction_note ? `<p class="fine"><strong>Shipping note:</strong> ${esc(q.restriction_note)}</p>` : ""}
    ${FXS.code !== "PKR" && FXS.rates[FXS.code] ? `<p class="fine">Charged in PKR: <strong>${moneyP(q.total)}</strong></p>` : ""}${fxNote()}`;
}
const couponHTML = () => `<div class="couponrow"><input id="couponIn" placeholder="Coupon code" autocomplete="off" maxlength="30" value="${esc(coupon)}" aria-label="Coupon code">
  <button type="button" class="btn ghost" data-coupon>${coupon ? "Update" : "Apply"}</button>${coupon ? '<button type="button" class="link" data-uncoupon>Remove</button>' : ""}</div>
  <p id="couponMsg" class="fine ${quote && quote.coupon_error ? "err" : "okmsg"}">${coupon && quote ? esc(quote.coupon_error || "Coupon applied.") : ""}</p>`;

function renderCart(){
  $("#cartCount").textContent = count();
  const title = $("#drawer .dh h3");
  if (view === "success") return renderSuccess();
  if (view === "checkout" && cart.length) return renderCheckout();
  view = "cart"; if (title) title.textContent = "Your cart";
  if(!cart.length){
    $("#cartBody").innerHTML = `<div class="cart-empty"><div class="bag" aria-hidden="true">◇</div><h3>Your cart is empty</h3><p>Add a product to get started.</p><button class="btn" data-close>Browse products</button></div>`;
    return;
  }
  $("#cartBody").innerHTML = cart.map(i => { const p = PRODUCTS.find(x => x.id === i.id) || {};
    return `<div class="line"><a class="thumb" tabindex="-1" aria-hidden="true" href="/product/${esc(i.id)}"><img src="${esc(p.image || "")}" alt=""></a>
    <div class="info"><strong>${esc(i.name)}</strong><span class="fine">${money(i.price)} each</span>
      <div class="qty"><button data-dec="${esc(i.id)}" aria-label="Decrease ${esc(i.name)}" ${i.qty <= 1 ? "disabled" : ""}>−</button><span aria-live="polite">${i.qty}</span><button data-inc="${esc(i.id)}" aria-label="Increase ${esc(i.name)}" ${i.qty >= MAX_QTY ? "disabled" : ""}>+</button></div></div>
    <div class="end"><span class="price">${money(i.price * i.qty)}</span><button class="link rm" data-remove="${esc(i.id)}" aria-label="Remove ${esc(i.name)}">Remove</button></div></div>`; }).join("")
    + `<button class="link clear" data-clear>Remove all products</button>${couponHTML()}<div id="sumBox">${totalsHTML()}</div>
    <button class="btn" style="width:100%" data-checkout ${quoteErr ? "disabled" : ""}>Checkout</button>
    <p class="fine">Prices, savings, delivery and tax are confirmed by our system before you order.</p>`;
}

let quoteTimer, quoteSeq = 0;
function refreshQuote(){
  clearTimeout(quoteTimer);
  if (!cart.length) { quote = null; quoteErr = ""; return; }
  quoteTimer = setTimeout(async () => {
    const seq = ++quoteSeq;
    try {
      const q = await api("quote", { items: cart.map(i => ({ product_id: i.id, quantity: i.qty })), coupon_code: coupon, country: dest.country, city: dest.city, currency: FXS.code });
      if (seq !== quoteSeq) return;
      quote = q; quoteErr = "";
      // the database is the source of truth: update shown prices if they changed
      let changed = false;
      for (const l of q.items || []) { const it = cart.find(i => i.id === l.product_id); if (it && Number(it.price) !== Number(l.price)) { it.price = Number(l.price); changed = true; } }
      if (changed) { save(); toast("Prices were updated to today's prices."); }
    } catch (e) { if (seq !== quoteSeq) return; quote = null; quoteErr = e.message; }
    const box = $("#sumBox"); if (box) box.innerHTML = totalsHTML();
    const msg = $("#couponMsg"); if (msg && coupon) { msg.textContent = quote ? (quote.coupon_error || "Coupon applied.") : ""; msg.className = "fine " + (quote && quote.coupon_error ? "err" : "okmsg"); }
    const go = document.querySelector("[data-checkout]"); if (go) go.disabled = !!quoteErr;
    const pb = $("#placeBtn"); if (pb) pb.disabled = !quote || !!(quote && quote.shipping_error);
    if (view === "cart") renderCartLinesOnly();
  }, 250);
}
function renderCartLinesOnly(){ if (view === "cart" && cart.length && !$("#couponIn:focus")) renderCart(); }

function renderCheckout(){
  $("#drawer .dh h3").textContent = "Checkout";
  const keep = {}; document.querySelectorAll("#coForm [name]").forEach(el => keep[el.name] = el.value);
  const me = window.PC_AUTH && window.PC_AUTH.profile;
  $("#cartBody").innerHTML = `<button class="link" data-back>&larr; Back to cart</button>
  <form id="coForm" novalidate>
    <div class="sum">${cart.map(l => `<div><span>${esc(l.name)} × ${l.qty}</span><span>${money(l.price * l.qty)}</span></div>`).join("")}</div>
    ${couponHTML()}
    <div id="sumBox">${totalsHTML()}</div>
    <h4>Contact details</h4>
    <label>Full name<input name="name" required maxlength="100" autocomplete="name"></label>
    <label>Phone (WhatsApp)<input name="phone" required maxlength="20" inputmode="tel" autocomplete="tel" placeholder="03XX XXXXXXX or +country code"></label>
    <label>Email (optional)<input name="email" type="email" maxlength="120" autocomplete="email"></label>
    <h4>Delivery address</h4>
    <label>Country<select name="country" id="coCountry">${SHIP.countries.map(c => `<option value="${esc(c.code)}"${c.code === dest.country ? " selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
    <label>Full address<input name="line1" required maxlength="200" autocomplete="street-address" placeholder="House, street, area"></label>
    <div class="two"><label>City<input name="city" id="coCity" required maxlength="80" autocomplete="address-level2" list="cityList" value="${esc(dest.city)}"><datalist id="cityList">${dest.country === "PK" ? SHIP.cities.map(c => `<option value="${esc(c)}">`).join("") : ""}</datalist></label>
    <label>Province / state<input name="province" maxlength="80" autocomplete="address-level1"></label></div>
    <label>Postal code (optional)<input name="postal_code" maxlength="12" autocomplete="postal-code"></label>
    <label class="chk"><input type="checkbox" name="bill_same" id="billSame" checked> Billing address is the same as delivery</label>
    <div id="billBox" hidden>
      <h4>Billing address</h4>
      <label>Name on billing<input name="bill_name" maxlength="100" autocomplete="billing name"></label>
      <label>Address<input name="bill_line1" maxlength="200" autocomplete="billing street-address"></label>
      <div class="two"><label>City<input name="bill_city" maxlength="80" autocomplete="billing address-level2"></label>
      <label>Province / state<input name="bill_province" maxlength="80" autocomplete="billing address-level1"></label></div>
      <div class="two"><label>Postal code<input name="bill_postal_code" maxlength="12" autocomplete="billing postal-code"></label>
      <label>Country<select name="bill_country">${SHIP.countries.map(c => `<option value="${esc(c.code)}"${c.code === dest.country ? " selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label></div>
    </div>
    <label>Order notes (optional)<textarea name="notes" maxlength="300" rows="2"></textarea></label>
    <input name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
    <h4>Payment</h4>
    <div class="payopts">
      <label class="opt"><input type="radio" name="pay" value="cod" checked> <span><strong>Cash on delivery</strong><small>Pay in cash when your order arrives.</small></span></label>
      <label class="opt${SHIP.online_payments ? "" : " off"}"><input type="radio" name="pay" value="online" ${SHIP.online_payments ? "" : "disabled"}> <span><strong>Pay online</strong><small>${SHIP.online_payments ? "Cards and wallets, on our payment partner's secure page. We never see or store your card details." : "Card and wallet payments will open here soon."}</small></span></label>
    </div>
    <p id="coErr" class="err" role="alert"></p>
    <button class="btn" style="width:100%" type="submit" id="placeBtn">Place order</button>
  </form>`;
  const fill = (k, v) => { const el = document.querySelector(`#coForm [name="${k}"]`); if (el && v) el.value = v; };
  if (me) { fill("name", me.name); fill("phone", me.phone); fill("email", me.email);
    const a = (window.PC_AUTH.addresses || []).find(x => x.is_default) || (window.PC_AUTH.addresses || [])[0];
    if (a) { fill("line1", a.line1); fill("city", a.city); fill("province", a.province); fill("postal_code", a.postal_code); } }
  Object.entries(keep).forEach(([k, v]) => { if (k === "pay" || k === "bill_same") return; fill(k, v); });
  if (keep.pay === "online" && SHIP.online_payments) { const r = document.querySelector('#coForm [name="pay"][value="online"]'); if (r) r.checked = true; }
  const bs = $("#billSame"); if (bs) { if (keep.bill_same === undefined && Object.keys(keep).length) {} bs.onchange = () => { $("#billBox").hidden = bs.checked; }; }
  const cc = $("#coCountry"), cy = $("#coCity");
  const sync = () => { dest = { country: cc.value, city: cy.value.trim() }; store.set("pc_dest", dest); const dl = $("#cityList"); if (dl) dl.innerHTML = dest.country === "PK" ? SHIP.cities.map(c => `<option value="${esc(c)}">`).join("") : ""; quote = null; const box = $("#sumBox"); if (box) box.innerHTML = totalsHTML(); refreshQuote(); };
  cc.onchange = sync; cy.onchange = sync; cy.oninput = () => { clearTimeout(sync.t); sync.t = setTimeout(sync, 500); };
  $("#coForm").onsubmit = placeOrder;
  if (!quote) refreshQuote();
}

function startCheckout(){ if (!cart.length) return; view = "checkout"; renderCart(); refreshQuote(); }

async function placeOrder(e){
  e.preventDefault();
  const f = new FormData(e.target), v = k => (f.get(k) || "").toString().trim(), err = $("#coErr");
  err.textContent = "";
  if (v("name").length < 2) return err.textContent = "Please enter your full name.";
  if (!/^\+?[0-9 -]{10,18}$/.test(v("phone"))) return err.textContent = "Please enter a valid phone number, e.g. 0300 1234567.";
  if (v("line1").length < 5) return err.textContent = "Please enter your full delivery address.";
  if (v("city").length < 2) return err.textContent = "Please enter your city.";
  if (quote && quote.shipping_error) return err.textContent = quote.shipping_error;
  const online = v("pay") === "online";
  const same = !!f.get("bill_same");
  if (!same && (v("bill_line1").length < 5 || v("bill_city").length < 2)) return err.textContent = "Please enter your full billing address, or tick “same as delivery”.";
  const btn = $("#placeBtn"); btn.disabled = true; btn.textContent = online ? "Opening secure payment…" : "Placing your order…";
  try {
    const r = await api("create-order", {
      customer: { name: v("name"), phone: v("phone"), email: v("email") },
      address: { line1: v("line1"), city: v("city"), province: v("province"), postal_code: v("postal_code"), country: v("country") },
      billing: same ? { same: true } : { same: false, name: v("bill_name"), line1: v("bill_line1"), city: v("bill_city"), province: v("bill_province"), postal_code: v("bill_postal_code"), country: v("bill_country") },
      items: cart.map(i => ({ product_id: i.id, quantity: i.qty })), payment_method: online ? "online" : "cod", currency: FXS.code,
      coupon_code: coupon, notes: v("notes"), website: v("website") });
    lastOrder = { ...r, name: v("name"), phone: v("phone") };
    if (r.payment_url) { cart = []; coupon = ""; quote = null; save(); window.location.href = r.payment_url; return; }
    cart = []; coupon = ""; quote = null; save(); view = "success"; renderCart();
    window.dispatchEvent(new Event("order:placed"));
  } catch (ex) { err.textContent = ex.message; btn.disabled = false; btn.textContent = "Place order"; }
}

function renderSuccess(){
  const o = lastOrder || {};
  $("#drawer .dh h3").textContent = "Order placed";
  $("#cartCount").textContent = 0;
  $("#cartBody").innerHTML = `<div class="success"><div class="tick" aria-hidden="true">✓</div>
    <h3>Thank you${o.name ? ", " + esc(o.name.split(" ")[0]) : ""}!</h3><p>Your order has been received.</p>
    <div class="ordno"><span>Order number</span><strong>${esc(o.order_number)}</strong></div>
    <div class="sum">${Number(o.bundle_discount) ? `<div class="disc"><span>Bundle savings</span><span>− ${money(o.bundle_discount)}</span></div>` : ""}
    ${Number(o.discount) ? `<div class="disc"><span>Coupon</span><span>− ${money(o.discount)}</span></div>` : ""}
    ${Number(o.shipping_fee) ? `<div><span>Delivery</span><span>${money(o.shipping_fee)}</span></div>` : `<div><span>Delivery</span><span>Free</span></div>`}
    ${Number(o.tax) ? `<div><span>${esc(o.tax_label || "Tax")}</span><span>${money(o.tax)}</span></div>` : ""}
    <div class="grand"><span>${o.payment_method === "online" ? "Total" : "Total to pay on delivery"}</span><span>${money(o.total || 0)}</span></div></div>
    ${FXS.code !== "PKR" && FXS.rates[FXS.code] ? `<p class="fine">Charged in PKR: <strong>${moneyP(o.total || 0)}</strong></p>` : ""}
    ${o.est_delivery ? `<p class="fine">Estimated delivery: ${esc(o.est_delivery)}</p>` : ""}
    ${o.payment_error ? `<p class="err">${esc(o.payment_error)}</p>` : ""}
    ${o.customs_note ? `<p class="fine"><strong>Customs and import duties:</strong> ${esc(o.customs_note)}</p>` : ""}
    <p class="fine">Please save your order number. We will contact you on WhatsApp to confirm your order.</p>
    ${WA_ON ? `<a class="btn" style="width:100%;text-align:center" target="_blank" rel="noopener" href="${wa("Hello PSORI CURE! I just placed order " + (o.order_number || "") + ". Please confirm it.")}">Confirm on WhatsApp</a>` : `<p class="fine">Need help? Use the <a href="/#contact">contact form</a>.</p>`}
    ${waHelp(o.order_number)}
    <a class="btn ghost" style="width:100%;text-align:center" href="/#track" data-close>Track your order</a>
    <button class="link" data-done>Continue shopping</button></div>`;
}

function setQty(id, d){
  const it = cart.find(i=>i.id===id); if(!it) return;
  if (d > 0 && it.qty >= MAX_QTY) return toast("You can order up to " + MAX_QTY + " of each product. For more, message us on WhatsApp.");
  it.qty = Math.min(MAX_QTY, Math.max(0, it.qty + d));
  if(it.qty < 1) cart = cart.filter(i=>i.id!==id);
  afterCartChange();
}
function removeItem(id){ const it = cart.find(i => i.id === id); cart = cart.filter(i => i.id !== id); afterCartChange(); if (it) toast(it.name + " removed"); }
function clearCart(){ if (!cart.length || !confirm("Remove all products from your cart?")) return; cart = []; afterCartChange(); toast("Cart cleared"); }
function afterCartChange(){ quote = null; quoteErr = ""; save(); renderCart(); refreshQuote(); }
// returns how many were really added (never more than MAX_QTY in the cart)
function addToCart(p, qty){
  qty = Math.max(1, Math.floor(Number(qty) || 1));
  if (p.stock === 0) { toast(p.name + " is out of stock."); return 0; }
  const it = cart.find(i=>i.id===p.id), have = it ? it.qty : 0, add = Math.min(qty, MAX_QTY - have);
  if (add <= 0) { toast("You already have the most we allow (" + MAX_QTY + ") of " + p.name + " in your cart."); return 0; }
  it ? it.qty += add : cart.push({id:p.id,name:p.name,price:p.price,qty:add});
  if (view === "success") view = "cart";
  afterCartChange();
  if (add < qty) toast("Only " + add + " more added: the limit is " + MAX_QTY + " per product.");
  return add;
}
let cartReturnFocus = null;
function openCart(open){
  const d=$("#drawer");
  if(open){ if (d.hidden) cartReturnFocus = document.activeElement; d.hidden=false; requestAnimationFrame(()=>{ d.classList.add("open"); const c = $("#cartClose"); if (c) c.focus(); }); refreshQuote(); }
  else { d.classList.remove("open"); setTimeout(()=>{ d.hidden=true; if (view === "success") { view = "cart"; renderCart(); } },300); if (cartReturnFocus && cartReturnFocus.focus) { try { cartReturnFocus.focus(); } catch (e) {} } cartReturnFocus = null; }
}
// Keyboard: Escape closes the cart; Tab stays inside the open cart
document.addEventListener("keydown", e => {
  const d = $("#drawer"); if (!d || d.hidden) return;
  if (e.key === "Escape" && !document.querySelector("#pcModal:not([hidden])")) { openCart(false); return; }
  if (e.key === "Tab") { const f = [...d.querySelectorAll("a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex='-1'])")].filter(x => x.offsetParent !== null); if (!f.length) return; const first = f[0], last = f[f.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
});

document.addEventListener("click", e => {
  const t = e.target.closest("[data-add],[data-inc],[data-dec],[data-remove],[data-clear],[data-close],[data-cat],[data-checkout],[data-back],[data-coupon],[data-uncoupon],[data-done]");
  if(t){
    if(t.dataset.add){ const p = PRODUCTS.find(x=>x.id===t.dataset.add); if (p && addToCart(p, 1)) toast(p.name + " added to cart"); }
    if(t.dataset.inc) setQty(t.dataset.inc, 1);
    if(t.dataset.dec) setQty(t.dataset.dec, -1);
    if(t.dataset.remove) removeItem(t.dataset.remove);
    if("clear" in t.dataset) clearCart();
    if("close" in t.dataset) openCart(false);
    if("cat" in t.dataset) renderProducts(t.dataset.cat);
    if("checkout" in t.dataset) startCheckout();
    if("back" in t.dataset){ view = "cart"; renderCart(); refreshQuote(); }
    if("coupon" in t.dataset){ coupon = (($("#couponIn") || {}).value || "").trim().toUpperCase(); save(); quote = null; const b = $("#sumBox"); if (b) b.innerHTML = totalsHTML(); refreshQuote(); }
    if("uncoupon" in t.dataset){ coupon = ""; save(); quote = null; renderCart(); refreshQuote(); }
    if("done" in t.dataset){ view = "cart"; renderCart(); openCart(false); }
  }
  const a = e.target.closest("a[href]");
  if(a && a.origin === location.origin && !a.hash && a.target !== "_blank" && !e.defaultPrevented){ e.preventDefault(); document.body.classList.add("leaving"); setTimeout(()=>location.href=a.href,250); }
});
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "couponIn") { e.preventDefault(); const b = document.querySelector("[data-coupon]"); if (b) b.click(); } });
// cart changed in another tab: keep this tab in step
window.addEventListener("storage", e => { if (e.key === "pc_cart") { cart = cleanCart(store.get("pc_cart", [])); quote = null; renderCart(); refreshQuote(); } });
$("#cartOpen").onclick = () => openCart(true);
$("#cartClose").onclick = () => openCart(false);
$("#aiBtn").onclick = () => { const p=$("#aiPanel"); p.hidden = !p.hidden; };
const yr=$("#yr"); if(yr) yr.textContent = new Date().getFullYear();
pcApplyWa();

// ===== Track order =====
const tf = $("#trackForm");
if (tf) tf.onsubmit = async e => {
  e.preventDefault();
  const out = $("#trackResult"), f = new FormData(tf), btn = tf.querySelector("button");
  out.className = "result"; out.textContent = "Checking…"; btn.disabled = true;
  try {
    const o = await api("track-order", { order_number: (f.get("order_number") || "").toString().trim(), phone: (f.get("phone") || "").toString().trim() });
    const pay = o.payment_status === "paid" ? (o.payment_provider ? "Paid online" : "Paid") : o.payment_status === "refunded" ? "Refunded" : o.payment_provider ? "Online payment, awaiting confirmation" : "Cash on delivery";
    out.innerHTML = `<div class="sum"><div><span>Order</span><strong>${esc(o.order_number)}</strong></div>
      ${o.created_at ? `<div><span>Order date</span><span>${esc(pcWhen(o.created_at))}</span></div>` : ""}
      <div><span>Status</span><strong>${esc(PC_LABEL[o.status] || o.status)}</strong></div>
      <div><span>Payment</span><span>${esc(pay)}</span></div>
      ${o.est_delivery ? `<div><span>Estimated delivery</span><span>${esc(o.est_delivery)}</span></div>` : ""}
      <div><span>Total</span><span>${moneyP(o.total)}</span></div>
      <div><span>Tracking number</span><span>${o.tracking_number ? esc(o.tracking_number) : "Not added yet"}</span></div>
      ${o.courier ? `<div><span>Courier</span><span>${esc(o.courier)}</span></div>` : ""}</div>
      ${(o.items || []).length ? `<ul class="oitems">${o.items.map(i => `<li>${esc(i.product_name)} × ${Number(i.quantity)}</li>`).join("")}</ul>` : ""}
      ${pcTimeline(o)}
      ${o.courier || o.tracking_number ? `<p class="fine">Courier details are updated by our team, so they can take a little time to appear.${o.tracking_url && /^https:\/\//.test(o.tracking_url) ? ` <a class="all" href="${esc(o.tracking_url)}" target="_blank" rel="noopener">Open the courier's tracking page</a>` : ""}</p>` : ""}
      ${pcRequestNote(o.request)}
      <h4 class="wahead">Need help with this order?</h4>${waHelp(o.order_number)}`;
  } catch (ex) { out.className = "result err"; out.textContent = ex.message; }
  btn.disabled = false;
};

// ===== Contact form =====
const cf = $("#contactForm");
if (cf) cf.onsubmit = async e => {
  e.preventDefault();
  const out = $("#contactResult"), f = new FormData(cf), btn = cf.querySelector("button"), v = k => (f.get(k) || "").toString().trim();
  out.className = "result"; out.textContent = "Sending…"; btn.disabled = true;
  try {
    const r = await api("support", { name: v("name"), phone: v("phone"), email: v("email"), message: v("message"), website: v("website") });
    out.textContent = r.message + " Reference: " + r.reference; cf.reset();
  } catch (ex) { out.className = "result err"; out.textContent = ex.message; }
  btn.disabled = false;
};

renderCart(); renderReviews();
reviewsReady.then(renderReviews);
Promise.all([productsReady, new Promise(r => window.addEventListener("load", () => setTimeout(r, 400)))]).then(() => {
  renderProducts(); const l = $("#loader"); if (l) l.classList.add("done");
});
// never keep the loading screen longer than 4 seconds
setTimeout(() => { const l = $("#loader"); if (l && !l.classList.contains("done")) { renderProducts(); l.classList.add("done"); } }, 4000);
// ===== Delivery countries, payment options and currency =====
(function(){
  const sel = document.createElement("select"); sel.id = "curSel"; sel.className = "cur-sel"; sel.setAttribute("aria-label", "Currency");
  sel.innerHTML = CUR_LIST.map(c => `<option value="${c}">${c}</option>`).join("");
  const wanted = String(store.get("pc_cur", "PKR") || "PKR"); if (CUR_LIST.includes(wanted)) sel.value = wanted;
  const cartBtn = $("#cartOpen"); if (cartBtn && cartBtn.parentNode) cartBtn.parentNode.insertBefore(sel, cartBtn);
  const fmtUp = iso => { try { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC", timeZoneName: "short" }); } catch (e) { return ""; } };
  const rerender = () => { try { renderProducts(); } catch (e) {} try { renderCart(); } catch (e) {} window.dispatchEvent(new Event("currency:changed")); };
  const useRates = fx => { if (!fx || !fx.rates) return;
    FXS.rates = fx.rates; FXS.updated = fmtUp(fx.updated_utc); FXS.source = fx.source || "";
    FXS.code = (CUR_LIST.includes(wanted) && fx.rates[wanted]) ? wanted : "PKR"; sel.value = FXS.code;
    [...sel.options].forEach(o => { o.disabled = !fx.rates[o.value]; });
    const f = $("footer small"); if (f && !$("#fxStamp") && fx.updated_utc) { const sp = document.createElement("span"); sp.id = "fxStamp"; sp.className = "fx-stamp"; sp.innerHTML = ` · Exchange rates by <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">ExchangeRate-API</a>, updated ${esc(FXS.updated)}.`; f.appendChild(sp); }
    if (FXS.code !== "PKR") rerender(); };
  sel.onchange = () => { if (!FXS.rates[sel.value]) { sel.value = FXS.code; return toast("Exchange rates are not available right now."); }
    FXS.code = sel.value; store.set("pc_cur", FXS.code); rerender(); refreshQuote(); toast("Prices shown in " + FXS.code + (FXS.code === "PKR" ? "." : ". You are charged in PKR.")); };
  window.fxReady = Promise.race([api("shipping-info").then(d => { SHIP = Object.assign(SHIP, d || {}); if (!SHIP.countries.find(c => c.code === dest.country)) dest.country = "PK"; useRates(d && d.fx); if (view === "checkout") renderCart(); }).catch(() => {}), new Promise(r => setTimeout(r, 2500))]);
  // coming back from the payment page
  const qs = new URLSearchParams(location.search), pay = qs.get("payment"), ord = (qs.get("order") || "").replace(/[^A-Za-z0-9-]/g, "");
  if (pay) {
    const msg = pay === "success" ? "Payment received for order " + ord + ". Thank you! We will contact you on WhatsApp to confirm."
      : pay === "cancelled" ? "Payment was cancelled. Order " + ord + " is saved. Message us on WhatsApp if you would like to pay another way."
      : "We could not confirm your payment" + (ord ? " for order " + ord : "") + ". If money was deducted, please message us on WhatsApp with your order number.";
    window.addEventListener("load", () => setTimeout(() => toast(msg), 600));
    try { history.replaceState(null, "", location.pathname + (location.hash || "")); } catch (e) {}
  }
})();
document.head.appendChild(Object.assign(document.createElement("script"),{src:"/chatbot.js"}));
