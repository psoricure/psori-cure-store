(function(){
const root=document.getElementById("product"); if(!root||typeof PRODUCTS==="undefined") return;
const p=PRODUCTS.find(x=>x.id===new URLSearchParams(location.search).get("id"));
if(!p){ root.innerHTML='<div class="empty">This product was not found. <a class="all" href="index.html#shop">Back to shop</a></div>'; return; }
document.title=p.name+" | PSORI CURE";
const off=p.stock===0;
const avail=p.stock==null?"Availability: message us on WhatsApp to confirm.":(p.stock>0?"In stock":"Out of stock");
const rev=REVIEWS.filter(r=>!r.productId||r.productId===p.id);
let qty=1;
root.innerHTML=`<a class="crumb" href="index.html#shop">&larr; All products</a>
<div class="pgrid"><div class="pimg"><img src="${esc(p.image)}" alt="${esc(p.name)}"></div>
<div class="pinfo"><span class="cat">${esc(p.category)}</span><h1>${esc(p.name)}</h1><span class="price">${money(p.price)}</span>
<p class="avail">${avail}</p><p>${esc(p.description)}</p>
<div class="buy"><div class="qtybox"><button id="qm" aria-label="Decrease quantity">-</button><span id="q">1</span><button id="qp" aria-label="Increase quantity">+</button></div>
<button class="btn" id="add" ${off?"disabled":""}>Add to cart</button><button class="btn ghost" id="buy" ${off?"disabled":""}>Buy now</button></div>
<details open><summary>Ingredients</summary><ul>${p.ingredients.map(i=>"<li>"+esc(i)+"</li>").join("")}</ul></details>
<details open><summary>How to use</summary>${p.howTo?"<p>"+esc(p.howTo)+"</p>":""}${p.howToNote?'<p class="note">'+esc(p.howToNote)+"</p>":""}</details>
<details open><summary>Precautions</summary><p>${esc(p.precautions)}</p></details></div></div>
<h2 class="sec">Related products</h2><div class="grid">${PRODUCTS.filter(x=>x.id!==p.id).map(cardHTML).join("")}</div>
<h2 class="sec">Customer reviews</h2><div class="grid">${rev.length?rev.map(r=>`<article class="card"><div class="b"><p>${esc(r.text)}</p><span class="price">${esc(r.name)}</span></div></article>`).join(""):'<div class="empty">Reviews from real customers will appear here.</div>'}</div>
<div class="sticky"><span class="price">${money(p.price)}</span><button class="btn" id="addS" ${off?"disabled":""}>Add to cart</button></div>`;
const q=root.querySelector("#q");
root.querySelector("#qm").onclick=()=>{qty=Math.max(1,qty-1);q.textContent=qty;};
root.querySelector("#qp").onclick=()=>{qty=Math.min(20,qty+1);q.textContent=qty;};
function add(){const it=cart.find(i=>i.id===p.id); it?it.qty+=qty:cart.push({id:p.id,name:p.name,price:p.price,qty}); save(); renderCart();}
root.querySelector("#add").onclick=()=>{add();toast(p.name+" added");};
root.querySelector("#addS").onclick=()=>{add();toast(p.name+" added");};
root.querySelector("#buy").onclick=()=>{add();openCart(true);};
})();
