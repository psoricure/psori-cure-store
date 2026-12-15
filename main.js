// ===== Settings: edit these =====
const WHATSAPP_NUMBER = "923192514842"; // country code + number, no + or spaces
const REVIEWS = []; // filled from the database (approved reviews only)
const MAX_QTY = 20; // most of one product per order (the server uses the same limit)
// ================================
const $ = s => document.querySelector(s);
const money = n => "PKR " + Number(n).toLocaleString("en-PK", { maximumFractionDigits: 2 });
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const stars = n => "★★★★★".slice(0, n) + "☆☆☆☆☆".slice(0, 5 - n);
const wa = (text) => "https://wa.me/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent(text);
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
    image: String(p.image || "").replace(/^\//, ""), images: p.images || [], stock: p.inStock == null ? null : (p.inStock ? 1 : 0),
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
  REVIEWS.splice(0, REVIEWS.length, ...list.map(r => ({ productId: r.product_id, name: r.name, text: r.body, title: r.title, rating: r.rating, verified: r.verified_purchase })));
}).catch(() => {});

const availHTML = p => p.stock === 0 ? '<span class="tag out">Out of stock</span>' : (p.stock > 0 ? '<span class="tag in">In stock</span>' : "");
const cardHTML = p => `<article class="card" data-card="${esc(p.id)}"><a class="ph" href="product.html?id=${esc(p.id)}"><img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy"></a>
    <button class="wish" data-wish="${esc(p.id)}" aria-label="Save ${esc(p.name)} to wishlist" aria-pressed="false">♡</button>
    <div class="b"><span class="cat">${esc(p.category)} ${availHTML(p)}</span><h3><a href="product.html?id=${esc(p.id)}">${esc(p.name)}</a></h3><span class="price">${money(p.price)}</span>
    <button class="btn" data-add="${esc(p.id)}" ${p.stock === 0 ? "disabled" : ""}>${p.stock === 0 ? "Out of stock" : "Add to cart"}</button>
    <label class="cmp"><input type="checkbox" data-compare="${esc(p.id)}"> Compare</label></div></article>`;
const reviewHTML = r => `<article class="card"><div class="b"><span class="stars" aria-label="${r.rating} out of 5">${stars(r.rating || 5)}</span>${r.title ? "<h3>" + esc(r.title) + "</h3>" : ""}<p>${esc(r.text)}</p><span class="price">${esc(r.name)}${r.verified ? ' <small class="verified">Verified purchase</small>' : ""}</span></div></article>`;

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
const count = () => cart.reduce((s,i)=>s+i.qty,0);

function totalsHTML(){
  if (quoteErr) return `<div class="sum"><p class="err">${esc(quoteErr)}</p></div>`;
  if (!quote) return `<div class="sum"><p class="fine">Checking today's prices…</p></div>`;
  return `<div class="sum">
    <div><span>Subtotal</span><span>${money(quote.subtotal)}</span></div>
    ${Number(quote.bundle_discount) ? `<div class="disc"><span>Bundle savings${(quote.bundles||[]).length ? " (" + esc(quote.bundles.map(b => b.name).join(", ")) + ")" : ""}</span><span>− ${money(quote.bundle_discount)}</span></div>` : ""}
    ${Number(quote.discount) ? `<div class="disc"><span>Coupon (${esc(quote.coupon_code)})</span><span>− ${money(quote.discount)}</span></div>` : ""}
    <div><span>Delivery</span><span>${Number(quote.shipping_fee) ? money(quote.shipping_fee) : "Free"}</span></div>
    <div class="grand"><span>Total</span><span>${money(quote.total)}</span></div></div>`;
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
    return `<div class="line"><a class="thumb" href="product.html?id=${esc(i.id)}"><img src="${esc(p.image || "")}" alt=""></a>
    <div class="info"><strong>${esc(i.name)}</strong><span class="fine">${money(i.price)} each</span>
      <div class="qty"><button data-dec="${esc(i.id)}" aria-label="Decrease ${esc(i.name)}" ${i.qty <= 1 ? "disabled" : ""}>−</button><span aria-live="polite">${i.qty}</span><button data-inc="${esc(i.id)}" aria-label="Increase ${esc(i.name)}" ${i.qty >= MAX_QTY ? "disabled" : ""}>+</button></div></div>
    <div class="end"><span class="price">${money(i.price * i.qty)}</span><button class="link rm" data-remove="${esc(i.id)}" aria-label="Remove ${esc(i.name)}">Remove</button></div></div>`; }).join("")
    + `<button class="link clear" data-clear>Remove all products</button>${couponHTML()}<div id="sumBox">${totalsHTML()}</div>
    <button class="btn" style="width:100%" data-checkout ${quoteErr ? "disabled" : ""}>Checkout</button>
    <p class="fine">Cash on delivery. Prices, savings and delivery are confirmed by our system before you order.</p>`;
}

let quoteTimer, quoteSeq = 0;
function refreshQuote(){
  clearTimeout(quoteTimer);
  if (!cart.length) { quote = null; quoteErr = ""; return; }
  quoteTimer = setTimeout(async () => {
    const seq = ++quoteSeq;
    try {
      const q = await api("quote", { items: cart.map(i => ({ product_id: i.id, quantity: i.qty })), coupon_code: coupon });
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
    <h4>Delivery details</h4>
    <label>Full name<input name="name" required maxlength="100" autocomplete="name"></label>
    <label>Phone (WhatsApp)<input name="phone" required maxlength="20" inputmode="tel" autocomplete="tel" placeholder="03XX XXXXXXX"></label>
    <label>Email (optional)<input name="email" type="email" maxlength="120" autocomplete="email"></label>
    <label>Full address<input name="line1" required maxlength="200" autocomplete="street-address" placeholder="House, street, area"></label>
    <div class="two"><label>City<input name="city" required maxlength="80" autocomplete="address-level2"></label>
    <label>Province<input name="province" maxlength="80" autocomplete="address-level1"></label></div>
    <label>Postal code (optional)<input name="postal_code" maxlength="12" autocomplete="postal-code"></label>
    <label>Order notes (optional)<textarea name="notes" maxlength="300" rows="2"></textarea></label>
    <input name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
    <div class="pay"><strong>Payment:</strong> Cash on delivery. You pay when your order arrives.</div>
    <p id="coErr" class="err" role="alert"></p>
    <button class="btn" style="width:100%" type="submit" id="placeBtn">Place order</button>
  </form>`;
  const fill = (k, v) => { const el = document.querySelector(`#coForm [name="${k}"]`); if (el && v) el.value = v; };
  if (me) { fill("name", me.name); fill("phone", me.phone); fill("email", me.email);
    const a = (window.PC_AUTH.addresses || []).find(x => x.is_default) || (window.PC_AUTH.addresses || [])[0];
    if (a) { fill("line1", a.line1); fill("city", a.city); fill("province", a.province); fill("postal_code", a.postal_code); } }
  Object.entries(keep).forEach(([k, v]) => fill(k, v));
  $("#coForm").onsubmit = placeOrder;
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
  const btn = $("#placeBtn"); btn.disabled = true; btn.textContent = "Placing your order…";
  try {
    const r = await api("create-order", {
      customer: { name: v("name"), phone: v("phone"), email: v("email") },
      address: { line1: v("line1"), city: v("city"), province: v("province"), postal_code: v("postal_code") },
      items: cart.map(i => ({ product_id: i.id, quantity: i.qty })), payment_method: "cod",
      coupon_code: coupon, notes: v("notes"), website: v("website") });
    lastOrder = { ...r, name: v("name"), phone: v("phone") };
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
    <div class="grand"><span>Total to pay on delivery</span><span>${money(o.total || 0)}</span></div></div>
    <p class="fine">Please save your order number. We will contact you on WhatsApp to confirm your order.</p>
    <a class="btn" style="width:100%;text-align:center" target="_blank" rel="noopener" href="${wa("Hello PSORI CURE, I just placed order " + (o.order_number || "") + ".")}">Confirm on WhatsApp</a>
    <a class="btn ghost" style="width:100%;text-align:center" href="index.html#track" data-close>Track your order</a>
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
function openCart(open){
  const d=$("#drawer");
  if(open){ d.hidden=false; requestAnimationFrame(()=>d.classList.add("open")); refreshQuote(); }
  else { d.classList.remove("open"); setTimeout(()=>{ d.hidden=true; if (view === "success") { view = "cart"; renderCart(); } },300); }
}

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
["#waFab","#waLink","#aiWa"].forEach(s => { const el=$(s); if(el) el.href = wa("Hello PSORI CURE, I have a question about your products."); });

// ===== Track order =====
const tf = $("#trackForm");
if (tf) tf.onsubmit = async e => {
  e.preventDefault();
  const out = $("#trackResult"), f = new FormData(tf), btn = tf.querySelector("button");
  out.className = "result"; out.textContent = "Checking…"; btn.disabled = true;
  try {
    const o = await api("track-order", { order_number: (f.get("order_number") || "").toString().trim(), phone: (f.get("phone") || "").toString().trim() });
    const label = { pending: "Received", confirmed: "Confirmed", packed: "Packed", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled", returned: "Returned" };
    out.innerHTML = `<div class="sum"><div><span>Order</span><strong>${esc(o.order_number)}</strong></div>
      <div><span>Status</span><strong>${esc(label[o.status] || o.status)}</strong></div>
      <div><span>Payment</span><span>${o.payment_status === "paid" ? "Paid" : "Cash on delivery"}</span></div>
      <div><span>Total</span><span>${money(o.total)}</span></div>
      ${o.courier ? `<div><span>Courier</span><span>${esc(o.courier)}${o.tracking_number ? " · " + esc(o.tracking_number) : ""}</span></div>` : ""}</div>`;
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
document.head.appendChild(Object.assign(document.createElement("script"),{src:"chatbot.js"}));
