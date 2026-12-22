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


  // mobile menu: the header links are hidden on small screens, so a "Menu" button opens them
  (function () {
    const nav = document.querySelector("header.top nav"), head = document.querySelector("header.top"); if (!nav || !head || head.querySelector(".menu-btn")) return;
    const st = document.createElement("style");
    st.textContent = ".menu-btn{display:none}@media(max-width:760px){header.top{flex-wrap:wrap;row-gap:.5rem}.menu-btn{display:flex;align-items:center;justify-content:center;gap:.6rem;order:99;flex:1 0 100%;background:none;border:1px solid var(--gold,#c9a43a);color:var(--gold,#c9a43a);padding:.7rem 1rem;font:inherit;font-size:1rem;letter-spacing:.12em;text-transform:uppercase;cursor:pointer}header.top nav.open{display:flex;flex-direction:column;order:100;flex:1 0 100%;gap:0;font-size:1.1rem;border:1px solid var(--line,#2b2b2b);background:rgba(10,10,8,.98)}header.top nav.open a{padding:1rem 1.2rem;border-bottom:1px solid var(--line,#2b2b2b)}header.top nav.open a:last-child{border-bottom:0}}";
    document.head.appendChild(st);
    const mb = document.createElement("button"); mb.type = "button"; mb.className = "menu-btn"; mb.setAttribute("aria-expanded", "false"); mb.setAttribute("aria-label", "Open menu"); mb.innerHTML = "☰ Menu";
    head.appendChild(mb);
    const set = (o) => { nav.classList.toggle("open", o); mb.setAttribute("aria-expanded", String(o)); mb.innerHTML = o ? "✕ Close" : "☰ Menu"; };
    mb.onclick = () => set(!nav.classList.contains("open"));
    nav.addEventListener("click", (e) => { if (e.target.closest("a")) set(false); });
  })();

  // skip link
  const main = document.querySelector("main"); if (main) { if (!main.id) main.id = "main"; const a = document.createElement("a"); a.className = "skip"; a.href = "#" + main.id; a.textContent = "Skip to main content"; document.body.prepend(a); }

  const btn = document.createElement("button"); btn.id = "a11yBtn"; btn.type = "button"; btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-controls", "a11yPanel"); btn.textContent = "♿ Accessibility";
  const panel = document.createElement("div"); panel.id = "a11yPanel"; panel.hidden = true; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Accessibility options");
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, TTS = "speechSynthesis" in window, VOK = !!(SR || (navigator.mediaDevices && navigator.mediaDevices.getUserMedia));
  panel.innerHTML = `<h2>Accessibility</h2>
    <div class="r"><button type="button" data-k="size-">A−</button><button type="button" data-k="size+">A+</button><button type="button" data-k="reset">Reset</button></div>
    <div class="r"><button type="button" data-t="contrast" aria-pressed="false">High contrast</button><button type="button" data-t="read" aria-pressed="false">Easy reading</button><button type="button" data-t="calm" aria-pressed="false">Less motion</button><button type="button" data-t="links" aria-pressed="false">Show links</button></div>
    <div class="r">${TTS ? '<button type="button" data-k="aloud">🔊 Read this page</button><button type="button" data-k="stop">Stop</button>' : ""}${VOK ? '<button type="button" data-k="voice">🎤 Voice commands</button>' : ""}</div>
    ${VOK ? '<div class="r"><label>🎙 Voice language <select id="a11yVL" aria-label="Voice language"><option value="auto">Auto (any language)</option><option value="ur-PK">اردو (Urdu)</option><option value="hi-IN">हिन्दी / Roman Urdu</option><option value="en-IN">English</option></select></label></div>' : ""}
    <p class="n" id="a11yNote" role="status">${VOK ? 'Say a command ("cart", "discover", "shop", "home", "track order", "bigger text", "read page"), or just ask a question and the assistant will answer aloud.' : "Voice needs Chrome (open this page in Chrome if you are inside WhatsApp or another app)."} Your choices stay on this device.</p>`;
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
  const vsel = panel.querySelector("#a11yVL");
  try { const sv = localStorage.getItem("pc_vl"); if (vsel && sv) vsel.value = sv; } catch (x) {}
  if (vsel) vsel.onchange = () => { try { localStorage.setItem("pc_vl", vsel.value); } catch (x) {} };
  const vlang = () => (vsel && vsel.value) || "auto";
  const BLOCKED = "The microphone is blocked. Tap the lock icon next to the web address, open Permissions and allow Microphone. If this page is open inside WhatsApp or another app, open it in Chrome instead.";
  function speak(t) { if (!TTS) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(String(t).slice(0, 1500)); u.lang = /[\u0600-\u06FF]/.test(t) ? "ur-PK" : /[\u0900-\u097F]/.test(t) ? "hi-IN" : "en-IN"; speechSynthesis.speak(u); }
  function askAssistant(text, lang) { // not a command: it is a question, so hand it to the shop assistant, which answers in writing and aloud
    const C = window.PCChat; if (!C || !C.askVoice) return 'Sorry, I did not understand "' + text + '".';
    toggle(false); C.open(true); C.askVoice(text, lang || vlang()); return "Asking the assistant…";
  }
  // Voice shopping: "naval oil cart mein daalo", "add psoriolio to cart", "ناول آئل کارٹ میں ڈالو"
  const ALIAS = { "naval-oil": /naval|nabhi|nabi|\u0646\u0627\u0648\u0644|\u0646\u0627\u0628\u06be\u06cc|\u0928\u0947\u0935\u0932|\u0928\u093e\u092d\u093f/, "psoriolio": /psorio|soriol|sori ?olio|\u0633\u0648\u0631\u06cc\u0648\u0644|\u0938\u094b\u0930\u093f\u092f\u094b\u0932/, "fullers-earth": /fuller|multani|mitti|mud|mask|\u0641\u0644\u0631|\u0645\u0644\u062a\u0627\u0646\u06cc|\u0645\u0679\u06cc|\u092b\u0941\u0932\u0930|\u092e\u0941\u0932\u094d\u0924\u093e\u0928\u0940/, "soaking-solution": /soak|bath|nahane|ghusal|\u063a\u0633\u0644|\u0646\u06c1\u0627\u0646\u06d2|\u0938\u094b\u0915|\u0928\u0939\u093e\u0928\u0947/ };
  const ADDW = /add|put|daal|dal |dalo|daalo|shamil|kar do|cart mein|\u0688\u0627\u0644|\u0634\u0627\u0645\u0644|\u0921\u093e\u0932|\u091c\u094b\u0921\u093c|\u0915\u093e\u0930\u094d\u091f \u092e\u0947\u0902/;
  function shopByVoice(text) {
    const q = String(text).toLowerCase(); if (!ADDW.test(q)) return null;
    let list = []; try { list = typeof PRODUCTS !== "undefined" ? PRODUCTS : []; } catch (e) {}
    const id = Object.keys(ALIAS).find((k) => ALIAS[k].test(q)); if (!id) return null;
    const p = list.find((x) => x.id === id);
    if (!p || typeof addToCart !== "function") { location.href = "/#shop"; return "Opening shop: add it from there"; }
    const n = addToCart(p, 1); return n ? p.name + " added to your cart" : "Could not add " + p.name;
  }
  function command(text, lang) {
    const q = String(text).toLowerCase();
    const go = (u) => { location.href = u; };
    const sv = shopByVoice(text); if (sv) return sv;
    if (/cart|tokri|ٹوکری|کارٹ|कार्ट|टोकरी/.test(q)) { const c = document.getElementById("cartOpen"); if (c) c.click(); return "Opening cart"; }
    if (/discover|ڈسکور|डिस्कवर/.test(q)) { go("/discover"); return "Opening Discover"; }
    if (/track|ٹریک|ट्रैक/.test(q)) { go("/#track"); return "Opening Track order"; }
    if (/^\s*(shop|products?|dukan|dukaan|دکان|شاپ|शॉप|प्रोडक्ट|दुकान)\s*$|open (the )?shop|shop kholo/.test(q)) { go("/#shop"); return "Opening shop"; }
    if (/^\s*(home|ghar|ہوم|گھر|होम|घर)\s*$|go home/.test(q)) { go("/"); return "Going home"; }
    if (/bigger|larger|zoom in|bara|bada|بڑا|बड़ा|बड़े/.test(q)) { s.size = Math.min(4, s.size + 1); save(); apply(); return "Text made bigger"; }
    if (/smaller|zoom out|chota|choti|چھوٹا|छोटा/.test(q)) { s.size = Math.max(-1, s.size - 1); save(); apply(); return "Text made smaller"; }
    if (/contrast/.test(q)) { s.contrast = !s.contrast; save(); apply(); sync(); return "Contrast changed"; }
    if (/read (this )?page|read aloud|aloud|sunao|سناؤ|पढ़ो|सुनाओ/.test(q)) { aloud(); return "Reading the page"; }
    if (/^\s*(stop|ruko|رکو|रुको)\s*$/.test(q)) { if (TTS) speechSynthesis.cancel(); return "Stopped"; }
    return askAssistant(text, lang);
  }
  let rec = null;
  panel.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.t) { s[b.dataset.t] = !s[b.dataset.t]; save(); apply(); sync(); return; }
    const k = b.dataset.k;
    if (k === "size+") s.size = Math.min(4, s.size + 1); else if (k === "size-") s.size = Math.max(-1, s.size - 1);
    else if (k === "reset") { s = Object.assign({}, def); if (TTS) speechSynthesis.cancel(); }
    else if (k === "aloud") { aloud(); return; } else if (k === "stop") { if (TTS) speechSynthesis.cancel(); return; }
    else if (k === "voice" && VOK) {
      if (rec) { rec.stop(); return; }
      if ((vlang() === "auto" || !SR) && window.PCChat && window.PCChat.listen) {
        note("Listening…");
        rec = window.PCChat.listen((text, lang) => { rec = null; if (text === null) { note(lang === "blocked" ? BLOCKED : "Voice is not available right now."); return; } if (!text) { note("I could not hear you. Please try again."); return; } note(command(text, lang)); }, (st) => { if (st === "thinking") note("Understanding…"); });
        return;
      }
      rec = new SR(); rec.lang = vlang(); rec.interimResults = false; rec.maxAlternatives = 1; note("Listening…");
      rec.onresult = (ev) => note(command(ev.results[0][0].transcript));
      rec.onerror = (ev) => note(ev.error === "not-allowed" || ev.error === "service-not-allowed" ? "The microphone is blocked. Tap the lock icon next to the web address, open Permissions and allow Microphone. If this page is open inside WhatsApp or another app, open it in Chrome instead. You can also tap the microphone key on your phone keyboard and speak." : "I could not hear you. Please try again.");
      rec.onend = () => { rec = null; }; try { rec.start(); } catch (x) { rec = null; } return;
    }
    save(); apply(); sync();
  });
})();
