// Accessibility assistant (Phase 10). A small panel on every page: bigger text, high contrast, easier reading, less motion,
// read the page aloud, and simple voice commands. Choices are saved only in this browser (no account, nothing sent to a server).
(function () {
  if (document.getElementById("a11yBtn")) return;
  const KEY = "pc_a11y", def = { size: 0, contrast: false, read: false, calm: false, links: false };
  let s = Object.assign({}, def); try { s = Object.assign(s, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} };
  const css = document.createElement("style");
  css.textContent = `
html.a11y-contrast{--black:#000;--card:#000;--text:#fff;--muted:#f1f1f1;--line:#ffd84d;--gold:#ffd84d}
html.a11y-contrast body{background:#000;color:#fff}html.a11y-contrast a{text-decoration:underline}
html.a11y-read body{line-height:1.95;letter-spacing:.04em;word-spacing:.12em}html.a11y-read p,html.a11y-read li{max-width:68ch}
html.a11y-calm *,html.a11y-calm *::before,html.a11y-calm *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
html.a11y-links a{text-decoration:underline!important;text-underline-offset:3px;outline:1px dashed currentColor;outline-offset:2px}
.skip{position:absolute;left:-999px;top:0;background:#ffd84d;color:#000;padding:.6rem 1rem;z-index:200}.skip:focus{left:.5rem;top:.5rem}
#a11yBtn{position:fixed;left:1rem;bottom:1rem;z-index:60;background:#050807;color:#d4b349;border:1px solid #d4b349;border-radius:999px;padding:.6rem 1rem;font:500 .9rem Jost,system-ui,sans-serif;cursor:pointer;box-shadow:0 8px 22px rgba(0,0,0,.5)}
#a11yPanel{position:fixed;left:1rem;bottom:4.2rem;z-index:61;width:min(320px,calc(100vw - 2rem));background:#0d1311;color:#e8e3d2;border:1px solid #d4b349;border-radius:6px;padding:1rem;font:400 .95rem/1.5 Jost,system-ui,sans-serif;box-shadow:0 14px 34px rgba(0,0,0,.6)}
#a11yPanel[hidden]{display:none}#a11yPanel h2{font:600 1.2rem Georgia,serif;color:#d4b349;margin:0 0 .6rem}
#a11yPanel .r{display:flex;gap:.4rem;flex-wrap:wrap;margin:.4rem 0}
#a11yPanel button{background:#050807;color:#d4b349;border:1px solid #d4b349;border-radius:3px;padding:.4rem .7rem;font:inherit;cursor:pointer}
#a11yPanel button[aria-pressed=true]{background:#d4b349;color:#050807}
#a11yPanel .n{font-size:.8rem;color:#a29f8e;margin:.4rem 0 0}
@media(max-width:760px){body.pp #a11yBtn{bottom:4.8rem}body.pp #a11yPanel{bottom:8rem}}body.has-tray #a11yBtn{bottom:4.6rem}body.has-tray #a11yPanel{bottom:7.8rem}
html.a11y-contrast #a11yPanel,html.a11y-contrast #a11yBtn{background:#000;color:#ffd84d;border-color:#ffd84d}`;
  document.head.appendChild(css);

  const html = document.documentElement, base = parseFloat(getComputedStyle(html).fontSize) || 16;
  const apply = () => { html.style.fontSize = base * (1 + s.size * 0.125) + "px"; html.classList.toggle("a11y-contrast", s.contrast); html.classList.toggle("a11y-read", s.read); html.classList.toggle("a11y-calm", s.calm); html.classList.toggle("a11y-links", s.links); };
  apply();

  // skip link
  const main = document.querySelector("main"); if (main) { if (!main.id) main.id = "main"; const a = document.createElement("a"); a.className = "skip"; a.href = "#" + main.id; a.textContent = "Skip to main content"; document.body.prepend(a); }

  const btn = document.createElement("button"); btn.id = "a11yBtn"; btn.type = "button"; btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-controls", "a11yPanel"); btn.textContent = "♿ Accessibility";
  const panel = document.createElement("div"); panel.id = "a11yPanel"; panel.hidden = true; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Accessibility options");
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, TTS = "speechSynthesis" in window;
  panel.innerHTML = `<h2>Accessibility</h2>
    <div class="r"><button type="button" data-k="size-">A−</button><button type="button" data-k="size+">A+</button><button type="button" data-k="reset">Reset</button></div>
    <div class="r"><button type="button" data-t="contrast" aria-pressed="false">High contrast</button><button type="button" data-t="read" aria-pressed="false">Easy reading</button><button type="button" data-t="calm" aria-pressed="false">Less motion</button><button type="button" data-t="links" aria-pressed="false">Show links</button></div>
    <div class="r">${TTS ? '<button type="button" data-k="aloud">🔊 Read this page</button><button type="button" data-k="stop">Stop</button>' : ""}${SR ? '<button type="button" data-k="voice">🎤 Voice commands</button>' : ""}</div>
    <p class="n" id="a11yNote" role="status">${SR ? 'Say: "open cart", "discover", "shop", "home", "track order", "bigger text", "read page".' : "Voice commands need Chrome or a similar browser."} Your choices stay on this device.</p>`;
  document.body.append(btn, panel);
  const note = (m) => { panel.querySelector("#a11yNote").textContent = m; };
  const sync = () => panel.querySelectorAll("[data-t]").forEach((b) => b.setAttribute("aria-pressed", String(!!s[b.dataset.t])));
  sync();
  const toggle = (open) => { panel.hidden = !open; btn.setAttribute("aria-expanded", String(open)); if (open) panel.querySelector("button").focus(); else btn.focus(); };
  btn.onclick = () => toggle(panel.hidden);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden) toggle(false); });

  function aloud() {
    if (!TTS) return; speechSynthesis.cancel();
    const m = document.querySelector("main"), sel = String(window.getSelection() || "").trim();
    const text = (sel || (m ? m.innerText : document.body.innerText)).replace(/\s+/g, " ").slice(0, 4000);
    const u = new SpeechSynthesisUtterance(text); u.lang = (document.documentElement.lang || "en") === "ur" ? "ur-PK" : "en-US"; speechSynthesis.speak(u);
  }
  function command(text) {
    const q = String(text).toLowerCase();
    const go = (u) => { location.href = u; };
    if (/cart|ٹوکری|کارٹ/.test(q)) { const c = document.getElementById("cartOpen"); if (c) c.click(); return "Opening cart"; }
    if (/discover|ڈسکور/.test(q)) { go("discover.html"); return "Opening Discover"; }
    if (/track/.test(q)) { go("index.html#track"); return "Opening Track order"; }
    if (/shop|products|dukan|خریدار/.test(q)) { go("index.html#shop"); return "Opening shop"; }
    if (/home|ہوم/.test(q)) { go("index.html"); return "Going home"; }
    if (/bigger|larger|zoom in|bara/.test(q)) { s.size = Math.min(4, s.size + 1); save(); apply(); return "Text made bigger"; }
    if (/smaller|zoom out|chota/.test(q)) { s.size = Math.max(-1, s.size - 1); save(); apply(); return "Text made smaller"; }
    if (/contrast/.test(q)) { s.contrast = !s.contrast; save(); apply(); sync(); return "Contrast changed"; }
    if (/read|aloud|sunao/.test(q)) { aloud(); return "Reading the page"; }
    if (/stop|ruko/.test(q)) { if (TTS) speechSynthesis.cancel(); return "Stopped"; }
    return 'Sorry, I did not understand "' + text + '".';
  }
  let rec = null;
  panel.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.t) { s[b.dataset.t] = !s[b.dataset.t]; save(); apply(); sync(); return; }
    const k = b.dataset.k;
    if (k === "size+") s.size = Math.min(4, s.size + 1); else if (k === "size-") s.size = Math.max(-1, s.size - 1);
    else if (k === "reset") { s = Object.assign({}, def); if (TTS) speechSynthesis.cancel(); }
    else if (k === "aloud") { aloud(); return; } else if (k === "stop") { if (TTS) speechSynthesis.cancel(); return; }
    else if (k === "voice" && SR) {
      if (rec) { rec.stop(); return; }
      rec = new SR(); rec.lang = (document.documentElement.lang || "en") === "ur" ? "ur-PK" : "en-US"; rec.interimResults = false; note("Listening…");
      rec.onresult = (ev) => note(command(ev.results[0][0].transcript));
      rec.onerror = (ev) => note(ev.error === "not-allowed" ? "Microphone permission was blocked." : "I could not hear you. Please try again.");
      rec.onend = () => { rec = null; }; try { rec.start(); } catch (x) { rec = null; } return;
    }
    save(); apply(); sync();
  });
})();
