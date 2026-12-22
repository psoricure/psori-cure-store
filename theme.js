// Light / dark switch. The shop is light (white and gold) by default; the button in the header switches to the black and gold look.
// The choice is kept only in this browser.
(function () {
  var KEY = "pc_theme", root = document.documentElement;
  function get() { try { return localStorage.getItem(KEY) === "dark" ? "dark" : "light"; } catch (e) { return "light"; } }
  function apply(t) { root.classList.toggle("dark", t === "dark"); var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", t === "dark" ? "#050807" : "#FFFFFF"); }
  apply(get());
  function mount() {
    var host = document.querySelector("header.top"); if (!host || document.getElementById("themeBtn")) return;
    var b = document.createElement("button"); b.id = "themeBtn"; b.type = "button"; b.className = "theme-btn";
    function paint() { var d = get() === "dark"; b.textContent = d ? "\u2600\uFE0F" : "\uD83C\uDF19"; b.setAttribute("aria-label", d ? "Switch to light mode" : "Switch to dark mode"); b.title = b.getAttribute("aria-label"); }
    b.onclick = function () { var t = get() === "dark" ? "light" : "dark"; try { localStorage.setItem(KEY, t); } catch (e) {} apply(t); paint(); };
    paint();
    var cart = host.querySelector(".cart-btn"); cart && cart.parentNode === host ? host.insertBefore(b, cart) : host.appendChild(b);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  window.PCTheme = { set: function (t) { try { localStorage.setItem(KEY, t); } catch (e) {} apply(t); var b = document.getElementById("themeBtn"); if (b) b.textContent = t === "dark" ? "\u2600\uFE0F" : "\uD83C\uDF19"; }, get: get };
})();
