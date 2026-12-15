// Product page. Waits for the products and reviews from the database, then draws the page.
Promise.all([productsReady, reviewsReady, window.fxReady || Promise.resolve()]).then(function(){
const root=document.getElementById("product"); if(!root||typeof PRODUCTS==="undefined") return;
const p=PRODUCTS.find(x=>x.id===new URLSearchParams(location.search).get("id"));
if(!p){ root.innerHTML='<div class="empty">This product was not found. <a class="all" href="index.html#shop">Back to shop</a></div>'; return; }
document.title=p.name+" | PSORI CURE";
if (window.Shop) Shop.addRecent(p.id);
const off=p.stock===0;
const avail=p.stock==null?"Availability: message us on WhatsApp to confirm.":(p.stock>0?"In stock":"Out of stock");
const rev=REVIEWS.filter(r=>!r.productId||r.productId===p.id);
const pics=(p.images||[]).filter(m=>m.kind!=="video").map(m=>String(m.url).replace(/^\//,""));
const gallery=pics.length>1?`<div class="thumbs">${pics.map((u,i)=>`<button data-pic="${esc(u)}" aria-label="Show image ${i+1}"><img src="${esc(u)}" alt=""></button>`).join("")}</div>`:"";
// related: same category first, then the rest
const related=PRODUCTS.filter(x=>x.id!==p.id).sort((a,b)=>(b.category===p.category)-(a.category===p.category)).slice(0,4);
let qty=1;
root.innerHTML=`<a class="crumb" href="index.html#shop">&larr; All products</a>
<div class="pgrid"><div><div class="pimg"><img id="mainPic" src="${esc(p.image)}" alt="${esc(p.name)}"></div>${gallery}</div>
<div class="pinfo"><span class="cat">${esc(p.category)}</span><h1>${esc(p.name)}</h1><span class="price">${money(p.price)}</span>
<p class="avail">${avail}</p><p>${esc(p.description)}</p>
<div class="buy"><div class="qtybox"><button id="qm" aria-label="Decrease quantity" disabled>−</button><span id="q" aria-live="polite">1</span><button id="qp" aria-label="Increase quantity">+</button></div>
<button class="btn" id="add" ${off?"disabled":""}>Add to cart</button><button class="btn ghost" id="buy" ${off?"disabled":""}>Buy now</button></div>
<a class="btn wabtn" data-wa-ask="${esc(p.name)}" data-wa-price="${esc(money(p.price))}" data-wa-url="${esc(location.origin+location.pathname+"?id="+encodeURIComponent(p.id))}" href="#" target="_blank" rel="noopener"><span class="waic" aria-hidden="true"></span>Ask on WhatsApp</a>
<div class="row" style="justify-content:flex-start;margin-bottom:1rem"><button class="link" data-wish="${esc(p.id)}">♡</button><span class="fine">Save to wishlist</span>
<label class="cmp"><input type="checkbox" data-compare="${esc(p.id)}"> Compare</label></div>
<details open><summary>Ingredients</summary><ul>${(p.ingredients||[]).map(i=>"<li>"+esc(i)+"</li>").join("")}</ul></details>
<details open><summary>How to use</summary>${p.howTo?"<p>"+esc(p.howTo)+"</p>":""}${p.howToNote?'<p class="note">'+esc(p.howToNote)+"</p>":""}</details>
<details open><summary>Precautions</summary><p>${esc(p.precautions)}</p></details></div></div>
<div data-bundles hidden><h2 class="sec">Save with a bundle</h2><div class="grid" id="bundleBox"></div></div>
<h2 class="sec">Related products</h2><div class="grid">${related.map(cardHTML).join("")}</div>
<div data-recent hidden><h2 class="sec">Recently viewed</h2><div class="grid" id="recentBox"></div></div>
<h2 class="sec">Customer reviews</h2><div class="grid">${rev.length?rev.map(reviewHTML).join(""):'<div class="empty">Reviews from real customers will appear here.</div>'}</div>
<div class="sticky"><span class="price">${money(p.price)}</span><button class="btn" id="addS" ${off?"disabled":""}>Add to cart</button></div>`;
const q=root.querySelector("#q"), qm=root.querySelector("#qm"), qp=root.querySelector("#qp");
const inCart=()=>{const it=cart.find(i=>i.id===p.id); return it?it.qty:0;};
const show=()=>{q.textContent=qty; qm.disabled=qty<=1; qp.disabled=qty>=MAX_QTY-inCart();};
qm.onclick=()=>{qty=Math.max(1,qty-1);show();};
qp.onclick=()=>{qty=Math.min(Math.max(1,MAX_QTY-inCart()),qty+1);show();};
const add=()=>{const n=addToCart(p,qty); if(n) toast(n+" × "+p.name+" added to cart"); qty=1; show(); return n;};
root.querySelector("#add").onclick=add;
root.querySelector("#addS").onclick=add;
root.querySelector("#buy").onclick=()=>{ if(add()||inCart()){ openCart(true); startCheckout(); } };
root.querySelectorAll("[data-pic]").forEach(b=>b.onclick=()=>{root.querySelector("#mainPic").src=b.dataset.pic;});
window.addEventListener("cart:changed",show); show();
if (typeof pcApplyWa==="function") pcApplyWa();
if (window.Shop) { Shop.renderRecent(p.id); Shop.updateHearts(); Shop.updateCompare(); Shop.bundlesReady.then(()=>Shop.renderBundles(p.id)); }
});
