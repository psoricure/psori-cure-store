// Extras for logged-in customers: Skin Diary, Spin the Wheel, and photo shrinking for reviews.
// It is only drawn inside the account window (see shop.js) and talks to /api/diary and /api/spin.
(function () {
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var call = function (p, body) { return (window.PCEnsure ? window.PCEnsure() : Promise.resolve()).then(function () { return api(p, body); }); };
  var today = function () { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); };

  // ---------- review photos: shrink to a small JPEG before sending ----------
  function shrink(file) {
    return new Promise(function (res, rej) {
      if (!file || !/^image\//.test(file.type)) return rej(new Error("Please choose a photo."));
      var url = URL.createObjectURL(file), img = new Image();
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error("This photo could not be read. Please try another one.")); };
      img.onload = function () {
        URL.revokeObjectURL(url);
        var k = Math.min(1, 700 / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        var q = 0.7, out = c.toDataURL("image/jpeg", q); while (out.length > 100000 && q > 0.3) { q -= 0.1; out = c.toDataURL("image/jpeg", q); }
        out.length > 100000 ? rej(new Error("This photo is too large. Please try another one.")) : res(out);
      };
      img.src = url;
    });
  }
  function photos(files) { var l = Array.prototype.slice.call(files || [], 0, 2); return Promise.all(l.map(shrink)); }

  // ---------- Skin Diary ----------
  var LAB = [["itch", "Itching"], ["dryness", "Dryness"], ["redness", "Redness"]], COL = { itch: "#B3412F", dryness: "#8A6A0F", redness: "#C0728A" };
  function chart(list) {
    var d = list.slice(0, 30).reverse(); if (d.length < 2) return '<p class="fine">Add at least two days to see your chart.</p>';
    var W = 300, H = 110, px = function (i) { return 10 + i * (W - 20) / (d.length - 1); }, py = function (v) { return H - 8 - v * (H - 16) / 10; };
    var lines = LAB.map(function (l) { return '<polyline fill="none" stroke="' + COL[l[0]] + '" stroke-width="2" points="' + d.map(function (e, i) { return px(i).toFixed(1) + "," + py(e[l[0]]).toFixed(1); }).join(" ") + '"/>'; }).join("");
    return '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Your last ' + d.length + ' diary days" style="width:100%;max-width:420px;background:var(--card);border:1px solid var(--line);border-radius:4px"><line x1="10" y1="' + py(0) + '" x2="' + (W - 10) + '" y2="' + py(0) + '" stroke="#ccc"/>' + lines + "</svg>" +
      '<p class="fine">' + LAB.map(function (l) { return '<span style="color:' + COL[l[0]] + '">&#9632;</span> ' + l[1]; }).join(" &nbsp; ") + " &nbsp;(0 = none, 10 = most)</p>";
  }
  function diary(box, note) {
    box.innerHTML = '<p class="fine">Loading your diary...</p>';
    call("diary").then(function (R) {
      if (R.setup) { box.innerHTML = '<p class="fine">The Skin Diary is not open yet. Please check back soon.</p>'; return; }
      var L = R.entries || [];
      box.innerHTML = (note ? '<p class="note" role="status">' + esc(note) + "</p>" : "") +
        '<p class="fine">A private daily note for you. It is not medical advice. If your skin worries you, please see a doctor.</p>' +
        '<form id="dForm" class="form" novalidate><label>Date<input type="date" name="date" value="' + today() + '" max="' + today() + '"></label>' +
        LAB.map(function (l) { return '<label><span>' + l[1] + ': <b data-out="' + l[0] + '">3</b> / 10</span><input type="range" name="' + l[0] + '" min="0" max="10" value="3"></label>'; }).join("") +
        '<label>Note (optional)<input name="note" maxlength="300" placeholder="e.g. used oil at night"></label><p class="err" role="alert"></p><button class="btn" type="submit">Save today</button></form>' +
        "<h4>Your last days</h4>" + chart(L) +
        (L.length ? '<ul class="dlist">' + L.slice(0, 14).map(function (e) { return "<li><b>" + esc(e.entry_date) + "</b>: itching " + e.itch + ", dryness " + e.dryness + ", redness " + e.redness + (e.note ? " &middot; " + esc(e.note) : "") + ' <button class="link" data-ddel="' + esc(e.id) + '">remove</button></li>'; }).join("") + "</ul>" : "");
      var f = box.querySelector("#dForm");
      f.addEventListener("input", function (ev) { var o = box.querySelector('[data-out="' + ev.target.name + '"]'); if (o) o.textContent = ev.target.value; });
      f.addEventListener("submit", function (ev) {
        ev.preventDefault(); var err = f.querySelector(".err"), b = f.querySelector("[type=submit]"); b.disabled = true; err.textContent = "";
        call("diary", { action: "save", date: f.date.value, itch: +f.itch.value, dryness: +f.dryness.value, redness: +f.redness.value, note: f.note.value }).then(function () { diary(box, "Saved."); }).catch(function (x) { err.textContent = x.message; b.disabled = false; });
      });
      box.onclick = function (ev) { var t = ev.target.closest("[data-ddel]"); if (!t) return; if (!confirm("Remove this day from your diary?")) return; call("diary", { action: "delete", id: t.dataset.ddel }).then(function () { diary(box, "Removed."); }).catch(function (x) { alert(x.message); }); };
    }).catch(function (x) { box.innerHTML = '<p class="fine">' + esc(x.message) + "</p>"; });
  }

  // ---------- Spin the Wheel ----------
  var WCOL = ["#D4B349", "#FBF7EA"];
  function wheelHTML(labels) {
    var n = labels.length, seg = 360 / n, grad = labels.map(function (_, i) { return WCOL[i % 2] + " " + (i * seg) + "deg " + ((i + 1) * seg) + "deg"; }).join(",");
    return '<div class="spinwrap"><div class="spinptr" aria-hidden="true">&#9660;</div><div class="spinwheel" id="sWheel" style="background:conic-gradient(' + grad + ')">' +
      labels.map(function (l, i) { return '<span style="transform:rotate(' + ((i + 0.5) * seg) + 'deg) translateY(-92px)">' + esc(l.length > 14 ? l.slice(0, 13) + "…" : l) + "</span>"; }).join("") + "</div></div>";
  }
  function spin(box) {
    box.innerHTML = '<p class="fine">Loading...</p>';
    call("spin").then(function (R) {
      if (!R.enabled) { box.innerHTML = '<p class="fine">' + esc(R.message || "The wheel is not open yet.") + "</p>"; return; }
      box.innerHTML = '<p class="fine">Spin once every week for a chance at a discount coupon.</p>' + wheelHTML(R.prizes) + '<p id="sRes" role="status"></p><button class="btn" id="sGo"' + (R.can_spin ? "" : " disabled") + ">" + (R.can_spin ? "Spin" : "Come back later") + "</button>" +
        (!R.can_spin && R.next_spin_at ? '<p class="fine">Next spin: ' + esc(new Date(R.next_spin_at).toDateString()) + "</p>" : "");
      var go = box.querySelector("#sGo"), wheel = box.querySelector("#sWheel"), res = box.querySelector("#sRes");
      go.onclick = function () {
        go.disabled = true; res.textContent = "";
        call("spin", { action: "spin" }).then(function (r) {
          var seg = 360 / R.prizes.length, deg = 360 * 6 - (r.index + 0.5) * seg;
          var calm = document.documentElement.classList.contains("a11y-calm");
          wheel.style.transition = calm ? "none" : "transform 4.2s cubic-bezier(.12,.7,.15,1)"; wheel.style.transform = "rotate(" + deg + "deg)";
          setTimeout(function () {
            res.innerHTML = r.won ? "<b>You won: " + esc(r.label) + "!</b><br>Your code: <b>" + esc(r.code) + "</b> (one use, orders over PKR " + esc(r.min_subtotal) + ", valid until " + esc(new Date(r.expires_at).toDateString()) + "). Enter it at checkout." : "<b>" + esc(r.label) + "</b>. Try again next week!";
            go.textContent = "Come back later";
          }, calm ? 50 : 4400);
        }).catch(function (x) { res.textContent = x.message; go.disabled = false; });
      };
    }).catch(function (x) { box.innerHTML = '<p class="fine">' + esc(x.message) + "</p>"; });
  }

  window.PCExtras = { mount: function (tab, box) { if (!box) return; tab === "diary" ? diary(box) : spin(box); }, photos: photos };
})();
