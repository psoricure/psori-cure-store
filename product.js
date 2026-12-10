// Product page. Waits for the products and reviews from the database, then draws the page.
Promise.all([productsReady, reviewsReady]).then(function(){
const root=document.getElementById("product"); if(!root||typeof PRODUCTS==="undefined") return;
const p=PRODUCTS.find(x=>x.id===new URLSearchParams(location.search).get("id"));
if(!p){ root.innerHTML='<div class="empty">This product was not found. <a class="all" href="index.html#shop">Back to shop</a></div>'; return; }
document.title=p.name+" | PSORI CURE";
const off=p.stock===0;
const avail=p.stock==null?"Availability: message us on WhatsApp to confirm.":(p.stock>0?"In stock":"Out of stock");
const rev=REVIEWS.filter(r=>!r.productId||r.productId===p.id);
const pics=(p.images||[]).filter(m=>m.kind!=="video").map(m=>String(m.url).replace(/^\//,""));
const gallery=pics.length>1?`<div class="thumbs">${pics.map((u,i)=>`<button data-pic="${esc(u)}" aria-label="Show image ${i+1}"><img src="${esc(u)}" alt=""></button>`).join("")}</div>`:"";
let qty=1;
root.innerHTML=`<a class="crumb" href="index.html#shop">&larr; All products</a>
<div class="pgrid"><div><div class="pimg"><img id="mainPic" src="${esc(p.image)}" alt="${esc(p.name)}"></div>${gallery}</div>
<div class="pinfo"><span class="cat">${esc(p.category)}</span><h1>${esc(p.name)}</h1><span class="price">${money(p.price)}</span>
<p class="avail">${avail}</p><p>${esc(p.description)}</p>
<div class="buy"><div class="qtybox"><button id="qm" aria-label="Decrease quantity">-</button><span id="q">1</span><button id="qp" aria-label="Increase quantity">+</button></div>
<button class="btn" id="add" ${off?"disabled":""}>Add to cart</button><button class="btn ghost" id="buy" ${off?"disabled":""}>Buy now</button></div>
<details open><summary>Ingredients</summary><ul>${(p.ingredients||[]).map(i=>"<li>"+esc(i)+"</li>").join("")}</ul></details>
<details open><summary>How to use</summary>${p.howTo?"<p>"+esc(p.howTo)+"</p>":""}${p.howToNote?'<p class="note">'+esc(p.howToNote)+"</p>":""}</details>
<details open><summary>Precautions</summary><p>${esc(p.precautions)}</p></details></div></div>
<h2 class="sec">Related products</h2><div class="grid">${PRODUCTS.filter(x=>x.id!==p.id).map(cardHTML).join("")}</div>
<h2 class="sec">Customer reviews</h2><div class="grid">${rev.length?rev.map(reviewHTML).join(""):'<div class="empty">Reviews from real customers will appear here.</div>'}</div>
<div class="sticky"><span class="price">${money(p.price)}</span><button class="btn" id="addS" ${off?"disabled":""}>Add to cart</button></div>`;
const q=root.querySelector("#q");
root.querySelector("#qm").onclick=()=>{qty=Math.max(1,qty-1);q.textContent=qty;};
root.querySelector("#qp").onclick=()=>{qty=Math.min(20,qty+1);q.textContent=qty;};
root.querySelector("#add").onclick=()=>{addToCart(p,qty);toast(p.name+" added");};
root.querySelector("#addS").onclick=()=>{addToCart(p,qty);toast(p.name+" added");};
root.querySelector("#buy").onclick=()=>{addToCart(p,qty);openCart(true);startCheckout();};
root.querySelectorAll("[data-pic]").forEach(b=>b.onclick=()=>{root.querySelector("#mainPic").src=b.dataset.pic;});
});
