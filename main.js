// ===== Settings: edit these =====
const WHATSAPP_NUMBER = "923192514842"; // country code + number, no + or spaces
const REVIEWS = []; // filled from the database (approved reviews only)
// ================================
const $ = s => document.querySelector(s);
const money = n => "PKR " + Number(n).toLocaleString("en-PK");
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const stars = n => "★★★★★".slice(0, n) + "☆☆☆☆☆".slice(0, 5 - n);
const wa = (text) => "https://wa.me/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent(text);
let cart = [];
try { cart = JSON.parse(localStorage.getItem("pc_cart") || "[]"); } catch (e) { cart = []; }
const save = () => { try { localStorage.setItem("pc_cart", JSON.stringify(cart)); } catch (e) {} };

function toast(msg){ const t=$("#toast"); t.textContent=msg; t.classList.add("show"); clearTimeout(toast.t); toast.t=setTimeout(()=>t.classList.remove("show"),2200); }

async function api(path, body) {
  const opt = body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  let res, data = {};
  try { res = await fetch("/api/" + path, opt); } catch (e) { throw new Error("Please check your internet connection and try again."); }
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) throw new Error((data && data.error) || "Something went wrong. Please try again.");
  return data;
}

// ===== Products: from the database; products.js is only a backup if the server cannot be reached =====
const productsReady = fetch("/api/products").then(r => r.ok ? r.json() : Promise.reject()).then(list => {
  if (!Array.isArray(list) || !list.length) return;
  const mapped = list.map(p => ({ id: p.id, name: p.name, price: p.price, currency: p.currency, category: p.category,
    image: String(p.image || "").replace(/^\//, ""), images: p.images || [], stock: p.inStock == null ? null : (p.inStock ? 1 : 0),
    description: p.description, ingredients: p.ingredients || [], howTo: p.howTo, howToNote: p.howToNote, precautions: p.precautions }));
  PRODUCTS.splice(0, PRODUCTS.length, ...mapped);
}).catch(() => {}).then(() => {
  // keep cart names and prices in step with the shop (final prices are always checked by the server)
  cart = cart.filter(i => PRODUCTS.some(p => p.id === i.id)).map(i => { const p = PRODUCTS.find(x => x.id === i.id); return { ...i, name: p.name, price: p.price }; });
  save(); renderCart();
});
const reviewsReady = fetch("/api/reviews").then(r => r.ok ? r.json() : []).then(list => {
  REVIEWS.splice(0, REVIEWS.length, ...list.map(r => ({ productId: r.product_id, name: r.name, text: r.body, title: r.title, rating: r.rating, verified: r.verified_purchase })));
}).catch(() => {});

const cardHTML = p => `<article class="card"><a class="ph" href="product.html?id=${esc(p.id)}"><img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy"></a>
    <div class="b"><span class="cat">${esc(p.category)}</span><h3><a href="product.html?id=${esc(p.id)}">${esc(p.name)}</a></h3><span class="price">${money(p.price)}</span>
    <button class="btn" data-add="${esc(p.id)}" ${p.stock === 0 ? "disabled" : ""}>${p.stock === 0 ? "Out of stock" : "Add to cart"}</button></div></article>`;
const reviewHTML = r => `<article class="card"><div class="b"><span class="stars" aria-label="${r.rating} out of 5">${stars(r.rating || 5)}</span>${r.title ? "<h3>" + esc(r.title) + "</h3>" : ""}<p>${esc(r.text)}</p><span class="price">${esc(r.name)}${r.verified ? ' <small class="verified">Verified purchase</small>' : ""}</span></div></article>`;

function renderProducts(filter){
  const box = $("#products"); if(!box) return;
  box.innerHTML = (filter ? PRODUCTS.filter(p => p.category === filter) : PRODUCTS).map(cardHTML).join("");
}
function renderReviews(){
  const rb=$("#reviews"); if(!rb) return;
  rb.innerHTML = REVIEWS.length ? REVIEWS.slice(0, 6).map(reviewHTML).join("") : `<div class="empty">Reviews from real customers will appear here.</div>`;
}

// ===== Cart, checkout and order success (all inside the cart drawer) =====
let view = "cart", quote = null, coupon = "", lastOrder = null;

function renderCart(){
  const count = cart.reduce((s,i)=>s+i.qty,0);
  $("#cartCount").textContent = count;
  const title = $("#drawer .dh h3");
  if (view === "success") return renderSuccess();
  if (view === "checkout" && cart.length) return renderCheckout();
  view = "cart"; if (title) title.textContent = "Your cart";
  if(!cart.length){
    $("#cartBody").innerHTML = `<div class="cart-empty"><h3>Your cart is empty</h3><p>Add a product to get started.</p><button class="btn" data-close>Browse products</button></div>`;
    return;
  }
  const total = cart.reduce((s,i)=>s+i.qty*i.price,0);
  $("#cartBody").innerHTML = cart.map(i => `<div class="line"><div><strong>${esc(i.name)}</strong><br><span class="price">${money(i.price)}</span></div>
    <div class="qty"><button data-dec="${esc(i.id)}" aria-label="Decrease">-</button><span>${i.qty}</span><button data-inc="${esc(i.id)}" aria-label="Increase">+</button></div></div>`).join("")
    + `<div class="total"><span>Subtotal</span><span>${money(total)}</span></div><button class="btn" style="width:100%" data-checkout>Checkout</button>
    <p class="fine">Cash on delivery. Delivery charges, if any, are shown at checkout.</p>`;
}

function summaryHTML(){
  if (!quote) return `<div class="sum"><p class="fine">Checking prices…</p></div>`;
  return `<div class="sum">${quote.items.map(l => `<div><span>${esc(l.name)} × ${l.qty}</span><span>${money(l.line)}</span></div>`).join("")}
    <div><span>Subtotal</span><span>${money(quote.subtotal)}</span></div>
    <div><span>Delivery</span><span>${Number(quote.shipping_fee) ? money(quote.shipping_fee) : "Free"}</span></div>
    ${Number(quote.discount) ? `<div class="disc"><span>Discount (${esc(quote.coupon_code)})</span><span>− ${money(quote.discount)}</span></div>` : ""}
    <div class="grand"><span>Total</span><span>${money(quote.total)}</span></div></div>`;
}

async function refreshQuote(){
  try {
    quote = await api("quote", { items: cart.map(i => ({ product_id: i.id, quantity: i.qty })), coupon_code: coupon });
    const msg = $("#couponMsg");
    if (msg) msg.textContent = coupon ? (quote.coupon_error || "Coupon applied.") : "";
    if (msg) msg.className = "fine " + (quote.coupon_error ? "err" : "okmsg");
  } catch (e) { quote = null; const s = $("#coErr"); if (s) s.textContent = e.message; }
  const box = $("#sumBox"); if (box) box.innerHTML = summaryHTML();
}

function renderCheckout(){
  $("#drawer .dh h3").textContent = "Checkout";
  const keep = {}; document.querySelectorAll("#coForm [name]").forEach(el => keep[el.name] = el.value);
  $("#cartBody").innerHTML = `<button class="link" data-back>&larr; Back to cart</button>
  <form id="coForm" novalidate>
    <div id="sumBox">${summaryHTML()}</div>
    <div class="couponrow"><input name="coupon" placeholder="Coupon code" autocomplete="off" maxlength="30"><button type="button" class="btn ghost" data-coupon>Apply</button></div>
    <p id="couponMsg" class="fine"></p>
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
  Object.entries(keep).forEach(([k, v]) => { const el = document.querySelector(`#coForm [name="${k}"]`); if (el) el.value = v; });
  if (!keep.coupon && coupon) $("#coForm [name=coupon]").value = coupon;
  $("#coForm").onsubmit = placeOrder;
}

function startCheckout(){ if (!cart.length) return; view = "checkout"; quote = null; renderCart(); refreshQuote(); }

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
    cart = []; save(); coupon = ""; view = "success"; renderCart();
  } catch (ex) { err.textContent = ex.message; btn.disabled = false; btn.textContent = "Place order"; }
}

function renderSuccess(){
  const o = lastOrder || {};
  $("#drawer .dh h3").textContent = "Order placed";
  $("#cartCount").textContent = 0;
  $("#cartBody").innerHTML = `<div class="success"><div class="tick" aria-hidden="true">✓</div>
    <h3>Thank you${o.name ? ", " + esc(o.name.split(" ")[0]) : ""}!</h3><p>Your order has been received.</p>
    <div class="ordno"><span>Order number</span><strong>${esc(o.order_number)}</strong></div>
    <div class="sum"><div><span>Total to pay on delivery</span><span>${money(o.total || 0)}</span></div></div>
    <p class="fine">Please save your order number. We will contact you on WhatsApp to confirm your order.</p>
    <a class="btn" style="width:100%;text-align:center" target="_blank" rel="noopener" href="${wa("Hello PSORI CURE, I just placed order " + (o.order_number || "") + ".")}">Confirm on WhatsApp</a>
    <a class="btn ghost" style="width:100%;text-align:center" href="index.html#track" data-close>Track your order</a>
    <button class="link" data-done>Continue shopping</button></div>`;
}

function setQty(id, d){
  const it = cart.find(i=>i.id===id); if(!it) return;
  it.qty = Math.min(20, it.qty + d); if(it.qty<=0) cart = cart.filter(i=>i.id!==id);
  save(); renderCart();
}
function addToCart(p, qty){
  const it = cart.find(i=>i.id===p.id);
  it ? it.qty = Math.min(20, it.qty + qty) : cart.push({id:p.id,name:p.name,price:p.price,qty:Math.min(20, qty)});
  if (view !== "checkout") view = "cart"; save(); renderCart(); if (view === "checkout") refreshQuote();
}
function openCart(open){
  const d=$("#drawer");
  if(open){ d.hidden=false; requestAnimationFrame(()=>d.classList.add("open")); }
  else { d.classList.remove("open"); setTimeout(()=>{ d.hidden=true; if (view === "success") { view = "cart"; renderCart(); } },300); }
}

document.addEventListener("click", e => {
  const t = e.target.closest("[data-add],[data-inc],[data-dec],[data-close],[data-cat],[data-checkout],[data-back],[data-coupon],[data-done]");
  if(t){
    if(t.dataset.add){ const p = PRODUCTS.find(x=>x.id===t.dataset.add); if (p) { addToCart(p, 1); toast(p.name + " added"); } }
    if(t.dataset.inc) setQty(t.dataset.inc, 1);
    if(t.dataset.dec) setQty(t.dataset.dec, -1);
    if("close" in t.dataset) openCart(false);
    if("cat" in t.dataset) renderProducts(t.dataset.cat);
    if("checkout" in t.dataset) startCheckout();
    if("back" in t.dataset){ view = "cart"; renderCart(); }
    if("coupon" in t.dataset){ coupon = ($("#coForm [name=coupon]").value || "").trim(); quote = null; $("#sumBox").innerHTML = summaryHTML(); refreshQuote(); }
    if("done" in t.dataset){ view = "cart"; renderCart(); openCart(false); }
  }
  const a = e.target.closest("a[href]");
  if(a && a.origin === location.origin && !a.hash && a.target !== "_blank"){ e.preventDefault(); document.body.classList.add("leaving"); setTimeout(()=>location.href=a.href,250); }
});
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
