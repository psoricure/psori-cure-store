// Product photo viewer (Phase 10): zoom, pan, swipe through angles, and a drag-to-spin 360 view.
// It only ever shows the real product photographs saved for the product (the admin can add more photos per product).
// Nothing here simulates skin results.
// product.js draws the page once the products, reviews and exchange rates are ready; the gallery waits for the same things, then upgrades the photo box.
Promise.all([typeof productsReady !== "undefined" ? productsReady : Promise.resolve(), typeof reviewsReady !== "undefined" ? reviewsReady : Promise.resolve(), window.fxReady || Promise.resolve()]).then(function build(tries) {
  const old = document.querySelector("#product .pimg");
  if (!old && typeof tries === "number" && tries < 20) return setTimeout(() => build(tries + 1), 150);
  if (!old && typeof tries !== "number") return setTimeout(() => build(1), 150);
  if (!old || typeof PRODUCTS === "undefined") return;
  const p = PRODUCTS.find((x) => x.id === new URLSearchParams(location.search).get("id")); if (!p) return;
  const urls = []; (p.images || []).filter((m) => m.kind !== "video" && m.url).forEach((m) => { const u = String(m.url).replace(/^\//, ""); if (!urls.includes(u)) urls.push(u); });
  if (!urls.length && p.image) urls.push(p.image); if (!urls.length) return;
  const alts = urls.map((u, i) => { const m = (p.images || []).find((x) => String(x.url).replace(/^\//, "") === u); return (m && m.alt) || p.name + (urls.length > 1 ? " - photo " + (i + 1) + " of " + urls.length : ""); });
  const box = old.parentElement; box.querySelectorAll(".thumbs").forEach((n) => n.remove());
  const g = document.createElement("div"); g.className = "gal";
  g.innerHTML = `<div class="stage" tabindex="0" role="group" aria-roledescription="image viewer" aria-label="${esc(p.name)} photos. Use the buttons, or arrow keys, plus and minus."><img id="mainPic" src="${esc(urls[0])}" alt="${esc(alts[0])}"></div>
    <div class="gbar"><button type="button" data-z="in" aria-label="Zoom in">+</button><button type="button" data-z="out" aria-label="Zoom out">−</button><button type="button" data-z="reset">Reset</button>
    ${urls.length > 1 ? '<button type="button" data-n="-1" aria-label="Previous photo">←</button><button type="button" data-n="1" aria-label="Next photo">→</button>' : ""}
    ${urls.length >= 4 ? '<button type="button" data-spin aria-pressed="false">360° spin</button>' : ""}<span class="fine" id="gcount" aria-live="polite">${urls.length > 1 ? "1 / " + urls.length : ""}</span></div>
    ${urls.length > 1 ? '<div class="gthumbs">' + urls.map((u, i) => `<button type="button" data-i="${i}" aria-label="Show photo ${i + 1}" ${i === 0 ? 'aria-current="true"' : ""}><img src="${esc(u)}" alt=""></button>`).join("") + "</div>" : ""}
    <p class="ghint" id="ghint">Tap or scroll to zoom, then drag to look closer.</p>`;
  old.replaceWith(g);
  const stage = g.querySelector(".stage"), img = g.querySelector("#mainPic"), hint = g.querySelector("#ghint");
  let i = 0, z = 1, x = 0, y = 0, spin = false;
  const clamp = () => { const w = stage.clientWidth, h = stage.clientHeight; x = Math.min(0, Math.max(w - w * z, x)); y = Math.min(0, Math.max(h - h * z, y)); };
  const paint = () => { clamp(); img.style.transform = `translate(${x}px,${y}px) scale(${z})`; stage.classList.toggle("zoomed", z > 1); };
  const zoomAt = (nz, cx, cy) => { nz = Math.min(4, Math.max(1, nz)); const k = nz / z; x = cx - (cx - x) * k; y = cy - (cy - y) * k; z = nz; if (z === 1) { x = 0; y = 0; } paint(); };
  const show = (n) => { i = (n + urls.length) % urls.length; img.src = urls[i]; img.alt = alts[i]; z = 1; x = y = 0; paint(); g.querySelectorAll("[data-i]").forEach((b) => { if (+b.dataset.i === i) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
    const c = g.querySelector("#gcount"); if (c && urls.length > 1) c.textContent = i + 1 + " / " + urls.length; };
  g.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const cx = stage.clientWidth / 2, cy = stage.clientHeight / 2;
    if (b.dataset.z === "in") zoomAt(z * 1.5, cx, cy); else if (b.dataset.z === "out") zoomAt(z / 1.5, cx, cy); else if (b.dataset.z === "reset") zoomAt(1, 0, 0);
    else if (b.dataset.n) show(i + +b.dataset.n); else if (b.dataset.i) show(+b.dataset.i);
    else if ("spin" in b.dataset) { spin = !spin; b.setAttribute("aria-pressed", spin); zoomAt(1, 0, 0); hint.textContent = spin ? "Drag left or right to turn the product." : "Tap or scroll to zoom, then drag to look closer."; }
  });
  stage.addEventListener("wheel", (e) => { e.preventDefault(); const r = stage.getBoundingClientRect(); zoomAt(z * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  let drag = null, moved = 0;
  stage.addEventListener("pointerdown", (e) => { drag = { px: e.clientX, py: e.clientY, x, y, i }; moved = 0; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener("pointermove", (e) => { if (!drag) return; const dx = e.clientX - drag.px, dy = e.clientY - drag.py; moved = Math.max(moved, Math.abs(dx) + Math.abs(dy));
    if (spin) { const step = Math.round(dx / 40); if (step) show(drag.i - step); } else if (z > 1) { x = drag.x + dx; y = drag.y + dy; paint(); } });
  stage.addEventListener("pointerup", (e) => { if (!drag) return; const dx = e.clientX - drag.px; const d = drag; drag = null;
    if (moved < 6 && !spin) { const r = stage.getBoundingClientRect(); z > 1 ? zoomAt(1, 0, 0) : zoomAt(2.5, e.clientX - r.left, e.clientY - r.top); }
    else if (!spin && z === 1 && urls.length > 1 && Math.abs(dx) > 50 && moved >= 6) show(d.i + (dx < 0 ? 1 : -1)); });
  stage.addEventListener("pointercancel", () => { drag = null; });
  stage.addEventListener("keydown", (e) => { const cx = stage.clientWidth / 2, cy = stage.clientHeight / 2;
    if (e.key === "+" || e.key === "=") zoomAt(z * 1.5, cx, cy); else if (e.key === "-") zoomAt(z / 1.5, cx, cy); else if (e.key === "0") zoomAt(1, 0, 0);
    else if (e.key === "ArrowRight" && z === 1) show(i + 1); else if (e.key === "ArrowLeft" && z === 1) show(i - 1); else return; e.preventDefault(); });
  window.addEventListener("resize", paint);
});
