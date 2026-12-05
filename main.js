// ===== Settings: edit these =====
const WHATSAPP_NUMBER = "923192514842"; // country code + number, no + or spaces
const REVIEWS = []; // add only real reviews: {name:"", text:""}
const PRODUCTS = [
  {id:"naval-oil", cat:"Oils", name:"Naval Oil", price:550, desc:"Coconut, almond and olive dropper oil.", img:""},
  {id:"psoriolio", cat:"Oils", name:"Psoriolio Anti-Itching Hair & Body Oil", price:1800, desc:"Hair and body oil for itchy skin.", img:""},
  {id:"mud-mask", cat:"Masks", name:"Fuller's Earth Emollient Multani Mud Mask", price:1000, desc:"Emollient Multani mud mask.", img:""},
  {id:"soak", cat:"Bath", name:"Anti Itching Soaking Solution", price:2200, desc:"A bath soak for itchy skin.", img:""}
];
// ================================
const $ = s => document.querySelector(s);
const money = n => "Rs " + n.toLocaleString("en-PK");
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
let cart = [];
try { cart = JSON.parse(localStorage.getItem("pc_cart") || "[]"); } catch (e) { cart = []; }
const save = () => { try { localStorage.setItem("pc_cart", JSON.stringify(cart)); } catch (e) {} };

function toast(msg){ const t=$("#toast"); t.textContent=msg; t.classList.add("show"); setTimeout(()=>t.classList.remove("show"),1800); }

function renderProducts(filter){
  const list = filter ? PRODUCTS.filter(p => p.cat === filter) : PRODUCTS;
  $("#products").innerHTML = list.map(p => `
    <article class="card"><div class="ph">${p.img ? `<img src="${esc(p.img)}" alt="${esc(p.name)}">` : esc(p.name[0])}</div>
    <div class="b"><h3>${esc(p.name)}</h3><p>${esc(p.desc)}</p><span class="price">${money(p.price)}</span>
    <button class="btn" data-add="${p.id}">Add to cart</button></div></article>`).join("");
}

function renderReviews(){
  $("#reviews").innerHTML = REVIEWS.length
    ? REVIEWS.map(r => `<article class="card"><div class="b"><p>${esc(r.text)}</p><span class="price">${esc(r.name)}</span></div></article>`).join("")
    : `<div class="empty">Reviews from real customers will appear here.</div>`;
}

function renderCart(){
  const count = cart.reduce((s,i)=>s+i.qty,0);
  $("#cartCount").textContent = count;
  if(!cart.length){
    $("#cartBody").innerHTML = `<div class="cart-empty"><h3>Your cart is empty</h3><p>Add a product to get started.</p><button class="btn" data-close>Browse products</button></div>`;
    return;
  }
  const total = cart.reduce((s,i)=>s+i.qty*i.price,0);
  $("#cartBody").innerHTML = cart.map(i => `<div class="line"><div><strong>${esc(i.name)}</strong><br><span class="price">${money(i.price)}</span></div>
    <div class="qty"><button data-dec="${i.id}" aria-label="Decrease">-</button><span>${i.qty}</span><button data-inc="${i.id}" aria-label="Increase">+</button></div></div>`).join("")
    + `<div class="total"><span>Total</span><span>${money(total)}</span></div><button class="btn" style="width:100%" disabled>Checkout opens soon</button>`;
}

function setQty(id, d){
  const it = cart.find(i=>i.id===id); if(!it) return;
  it.qty += d; if(it.qty<=0) cart = cart.filter(i=>i.id!==id);
  save(); renderCart();
}
function openCart(open){
  const d=$("#drawer");
  if(open){ d.hidden=false; requestAnimationFrame(()=>d.classList.add("open")); }
  else { d.classList.remove("open"); setTimeout(()=>d.hidden=true,300); }
}

document.addEventListener("click", e => {
  const t = e.target.closest("[data-add],[data-inc],[data-dec],[data-close],[data-cat]");
  if(t){
    if(t.dataset.add){
      const p = PRODUCTS.find(x=>x.id===t.dataset.add), it = cart.find(i=>i.id===p.id);
      it ? it.qty++ : cart.push({id:p.id,name:p.name,price:p.price,qty:1});
      save(); renderCart(); toast(p.name + " added");
    }
    if(t.dataset.inc) setQty(t.dataset.inc, 1);
    if(t.dataset.dec) setQty(t.dataset.dec, -1);
    if("close" in t.dataset) openCart(false);
    if(t.dataset.cat) renderProducts(t.dataset.cat);
  }
  const a = e.target.closest("a[href]");
  if(a && a.origin === location.origin && !a.hash && a.target !== "_blank"){ e.preventDefault(); document.body.classList.add("leaving"); setTimeout(()=>location.href=a.href,250); }
});
$("#cartOpen").onclick = () => openCart(true);
$("#cartClose").onclick = () => openCart(false);
$("#aiBtn").onclick = () => { const p=$("#aiPanel"); p.hidden = !p.hidden; };
$("#yr").textContent = new Date().getFullYear();

const wa = "https://wa.me/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent("Hello PSORI CURE, I have a question about your products.");
["#waFab","#waLink","#aiWa"].forEach(s => $(s).href = wa);

renderCart(); renderReviews();
window.addEventListener("load", () => {
  setTimeout(() => { renderProducts(); $("#loader").classList.add("done"); }, 900);
});
