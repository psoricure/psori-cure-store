// Discover: advanced AI shopping tools. All answers come from /api/ai-shop, which only uses the live product catalogue.
(function () {
  const root = document.getElementById("disc"); if (!root) return;
  const $ = (s, r) => (r || root).querySelector(s), $$ = (s, r) => [...(r || root).querySelectorAll(s)];
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  let LANG = store.get("pc_dlang", "en"), tab = (location.hash || "").replace("#", "") || "find", speakOn = store.get("pc_speak", false);
  const TABS = ["find", "quiz", "foryou", "compare", "gift", "bundles", "ingredients", "memory"];
  if (!TABS.includes(tab)) tab = "find";

  const T = {
    en: { title: "Discover the right product", intro: "Smart tools to help you choose. Every answer uses our real product list, prices and ingredients. These are skincare products, not medicine.",
      find: "Find", quiz: "Quiz", foryou: "For you", compare: "Compare", gift: "Gifts", bundles: "Bundles", ingredients: "Ingredients", memory: "My memory",
      q: "Tell us what you need, e.g. itchy scalp under 3000", search: "Search", mic: "Speak", photo: "Search with a photo", speak: "Read answers aloud", add: "Add to cart", view: "View product", none: "Nothing found.", loading: "Thinking…" },
    ur: { title: "اپنے لیے درست پروڈکٹ چنیں", intro: "چننے میں مدد کے لیے ذہین ٹولز۔ ہر جواب ہماری اصل پروڈکٹ لسٹ، قیمتوں اور اجزاء سے آتا ہے۔ یہ اسکن کیئر پروڈکٹس ہیں، دوا نہیں۔",
      find: "تلاش", quiz: "کوئز", foryou: "آپ کے لیے", compare: "موازنہ", gift: "تحفہ", bundles: "بنڈل", ingredients: "اجزاء", memory: "میری یادداشت",
      q: "بتائیں آپ کو کیا چاہیے، مثلاً خارش والی کھوپڑی، 3000 سے کم", search: "تلاش کریں", mic: "بولیں", photo: "تصویر سے تلاش کریں", speak: "جوابات بول کر سنائیں", add: "کارٹ میں ڈالیں", view: "پروڈکٹ دیکھیں", none: "کچھ نہیں ملا۔", loading: "سوچ رہا ہوں…" },
    roman: { title: "Apne liye sahi product chunein", intro: "Chunne mein madad ke tools. Har jawab hamari asli product list, qeematon aur ajza se aata hai. Ye skincare products hain, dawa nahi.",
      find: "Talash", quiz: "Quiz", foryou: "Aap ke liye", compare: "Muazna", gift: "Tohfa", bundles: "Bundles", ingredients: "Ajza", memory: "Meri yaadasht",
      q: "Batayein kya chahiye, jaise kharish wala sar, 3000 se kam", search: "Talash karein", mic: "Bolein", photo: "Photo se talash karein", speak: "Jawab bol kar sunayein", add: "Cart mein dalein", view: "Product dekhein", none: "Kuch nahi mila.", loading: "Soch raha hoon…" }
  };
  const t = (k) => (T[LANG] && T[LANG][k]) || T.en[k] || k;
  const speechLang = () => ({ en: "en-US", ur: "ur-PK", roman: "ur-PK" }[LANG]);
  const call = (body) => api("ai-shop", { lang: LANG, ...body });
  const prod = (id) => (typeof PRODUCTS !== "undefined" ? PRODUCTS : []).find((p) => p.id === id);
  const busy = (el) => { el.innerHTML = '<p class="fine" role="status">' + esc(t("loading")) + "</p>"; };
  const err = (el, e) => { el.innerHTML = '<p class="err" role="alert">' + esc(e.message || "Something went wrong.") + "</p>"; };

  // ----- speaking: the answer is read in the language the customer used -----
  const ROMAN = /\b(kharish|khujli|baal|chahiye|mujhe|mere|kya|hai|hain|nahi|tel|jild|khushki|dawa|kam|se|wala|wali|liye|aur|dikhao|batao|bataiye|sasta|qeemat|kitna|kitne|nahana)\b/i;
  const detect = (txt) => (/[\u0600-\u06FF]/.test(txt) ? "ur" : ROMAN.test(txt) ? "roman" : "en");
  const voiceFor = (prefix) => { try { return speechSynthesis.getVoices().find((v) => v.lang && v.lang.toLowerCase().replace("_", "-").startsWith(prefix)); } catch (e) { return null; } };
  const UR = { found: "ہمیں یہ ملا: ", price: "قیمت", rs: "روپے", none: "کوئی مطابقت نہیں ملی۔ دوسرے الفاظ آزمائیں۔" };
  function say(r, force, lang) {
    if ((!speakOn && !force) || !("speechSynthesis" in window)) return;
    const list = r.results || [], L = lang || LANG; let text, vlang, voice;
    const urText = list.length ? UR.found + list.map((x) => x.name + "، " + UR.price + " " + x.price + " " + UR.rs).join("۔ ") : (r.message && /[\u0600-\u06FF]/.test(r.message) ? r.message : UR.none);
    if (L === "en") { text = list.length ? "I found " + list.map((x) => x.name + ", " + x.price + " rupees").join(". ") : r.message || "Nothing found."; vlang = "en-US"; voice = voiceFor("en"); }
    else if (voiceFor("ur")) { text = urText; vlang = "ur-PK"; voice = voiceFor("ur"); }
    else if (L === "roman") { text = list.length ? "Humein ye mila. " + list.map((x) => x.name + ", qeemat " + x.price + " rupay").join(". ") : r.message || "Kuch nahi mila."; vlang = "en-IN"; voice = voiceFor("en-in") || voiceFor("en"); }
    else { const n = $("#micNote"); if (n) n.textContent = "آپ کے ڈیوائس میں اردو آواز موجود نہیں، اس لیے جواب صرف لکھا ہوا دکھایا گیا ہے۔"; return; }
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(String(text).slice(0, 700)); u.lang = vlang; if (voice) u.voice = voice; speechSynthesis.speak(u); } catch (e) {}
  }
  const speak = (text) => { if (!speakOn || !("speechSynthesis" in window) || !text) return; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(String(text).slice(0, 600)); u.lang = speechLang(); speechSynthesis.speak(u); } catch (e) {} };
  let findRef = null;
  function cards(list, note) {
    if (!list || !list.length) return '<p class="empty">' + esc(note || t("none")) + "</p>";
    return '<div class="dgrid">' + list.map((x) => { const p = prod(x.id) || {}, off = !!x.out;
      return `<article class="dcard">${p.image ? `<a href="product.html?id=${encodeURIComponent(x.id)}"><img src="${esc(p.image)}" alt="${esc(x.name)}" loading="lazy"></a>` : ""}
        <div class="b"><span class="cat">${esc(x.category || "")}</span><h3><a href="product.html?id=${encodeURIComponent(x.id)}">${esc(x.name)}</a></h3>
        <span class="price">${esc(money(x.price))}</span><span class="stock ${off ? "off" : ""}">${esc(x.stock)}</span>
        ${x.reason ? `<p>${esc(x.reason)}</p>` : ""}
        <div class="btnrow"><button class="btn" data-dadd="${esc(x.id)}" ${off ? "disabled" : ""}>${esc(t("add"))}</button><a class="btn ghost" href="product.html?id=${encodeURIComponent(x.id)}">${esc(t("view"))}</a></div></div></article>`; }).join("") + "</div>";
  }
  const note = (m) => (m ? `<p class="fine">${esc(m)}</p>` : "");
  const loggedIn = () => !!(window.PC_AUTH && window.PC_AUTH.token);

  // ---------- tabs ----------
  const views = {
    find() {
      return `<form id="fForm" class="dform" role="search"><label class="sr" for="fq">${esc(t("q"))}</label>
        <input id="fq" type="search" maxlength="300" placeholder="${esc(t("q"))}" autocomplete="off">
        <div class="btnrow"><button class="btn" type="submit">${esc(t("search"))}</button><button class="btn ghost" type="button" id="mic" aria-pressed="false">🎤 ${esc(t("mic"))}</button><label class="sr" for="vl">Voice language</label><select id="vl" class="vsel"><option value="en-US">English</option><option value="ur-PK">اردو</option></select>
        <label class="btn ghost filebtn">📷 ${esc(t("photo"))}<input id="ph" type="file" accept="image/jpeg,image/png,image/webp" hidden></label></div>
        <label class="opt"><input type="checkbox" id="spk" ${speakOn ? "checked" : ""}> ${esc(t("speak"))}</label>
        <p class="fine" id="micNote"></p></form><div id="out" aria-live="polite"></div>
        <p class="fine">Photo search: we only match product bottles to our catalogue. We never comment on skin in photos.</p>`;
    },
    quiz() {
      const opt = (n, label, vals) => `<fieldset><legend>${label}</legend>${vals.map(([v, l], i) => `<label class="opt"><input type="radio" name="${n}" value="${esc(v)}" ${i === 0 ? "checked" : ""}> ${esc(l)}</label>`).join("")}</fieldset>`;
      return `<form id="qForm" class="dform">${opt("concern", "1. What bothers you most?", [["itching", "Itchy skin"], ["dryness", "Dry or rough skin"], ["face", "Oily or acne-prone face"], ["sensitive", "Sensitive skin"]])}
        ${opt("area", "2. Where will you use it?", [["body", "Body"], ["scalp", "Scalp and hair"], ["face", "Face"], ["bath", "In the bath"]])}
        ${opt("budget", "3. Your budget", [["", "Any budget"], ["1000", "Up to PKR 1,000"], ["2500", "Up to PKR 2,500"]])}
        <button class="btn" type="submit">Show my picks</button></form><div id="out" aria-live="polite"></div>`;
    },
    foryou() { return '<div id="out" aria-live="polite"></div><p class="fine">Picks use only what you choose to share: products you viewed on this device, and your shopping memory if you turned it on.</p>'; },
    compare() {
      const list = typeof PRODUCTS !== "undefined" ? PRODUCTS : [];
      return `<form id="cForm" class="dform"><fieldset><legend>Choose 2 or 3 products</legend>${list.map((p) => `<label class="opt"><input type="checkbox" name="cmp" value="${esc(p.id)}"> ${esc(p.name)} <span class="fine">${esc(money(p.price))}</span></label>`).join("")}</fieldset>
        <button class="btn" type="submit">Compare</button></form><div id="out" aria-live="polite"></div>`;
    },
    gift() {
      return `<form id="gForm" class="dform"><label>Budget (PKR)<input name="budget" type="number" min="500" max="100000" step="100" value="3000" required></label>
        <label>Main concern (optional)<select name="concern"><option value="">Any</option>${Object.entries(window.__concerns || {}).map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join("")}</select></label>
        <button class="btn" type="submit">Find gift ideas</button></form><div id="out" aria-live="polite"></div>`;
    },
    bundles() {
      const list = typeof PRODUCTS !== "undefined" ? PRODUCTS : [];
      return `<form id="bForm" class="dform"><label>Choose a product<select name="pid">${list.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select></label>
        <button class="btn" type="submit">Show bundles and pairings</button></form><div id="out" aria-live="polite"></div>`;
    },
    ingredients() {
      return `<form id="iForm" class="dform" role="search"><label class="sr" for="iq">Search ingredients</label><input id="iq" type="search" maxlength="80" placeholder="Search an ingredient, e.g. glycerin or oats"></form><div id="out" aria-live="polite"></div>`;
    },
    memory() { return '<div id="out"></div>'; }
  };

  // ---------- actions per tab ----------
  const run = {
    find() {
      const out = $("#out"), doFind = async (q, voice) => { if (q.trim().length < 2) return; busy(out); try { const r = await call({ action: "find", query: q }); out.innerHTML = note(r.budget ? ({ en: "Budget: up to PKR ", ur: "بجٹ: زیادہ سے زیادہ روپے ", roman: "Budget: ziyada se ziyada PKR " }[LANG]) + r.budget : "") + cards(r.results, r.message); say(r, !!voice); } catch (e) { err(out, e); } };
      findRef = doFind;
      $("#fForm").onsubmit = (e) => { e.preventDefault(); doFind($("#fq").value); };
      $("#spk").onchange = (e) => { speakOn = e.target.checked; store.set("pc_speak", speakOn); if (!speakOn && "speechSynthesis" in window) speechSynthesis.cancel(); };
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition, mic = $("#mic"), vl = $("#vl");
      vl.value = store.get("pc_vl", LANG === "en" ? "en-US" : "ur-PK"); vl.onchange = () => store.set("pc_vl", vl.value);
      if (!SR) { mic.disabled = true; vl.disabled = true; $("#micNote").textContent = "Voice input is not available in this browser. Chrome on Android or desktop supports it. You can still type."; }
      else { let rec = null; mic.onclick = () => {
        if (rec) { rec.stop(); return; }
        rec = new SR(); rec.lang = vl.value; rec.interimResults = false; rec.maxAlternatives = 1; mic.setAttribute("aria-pressed", "true"); $("#micNote").textContent = vl.value === "ur-PK" ? "سن رہا ہوں…" : "Listening…";
        rec.onresult = (ev) => { const q = ev.results[0][0].transcript, d = detect(q), keep = d === "ur" && LANG === "roman";
          if (d !== LANG && !keep) { LANG = d; store.set("pc_dlang", LANG); draw(); } // the page switches to the language the customer spoke
          if ($("#fq")) $("#fq").value = q; findRef && findRef(q, true); };
        rec.onerror = (ev) => { $("#micNote").textContent = ev.error === "not-allowed" ? "Microphone permission was blocked. You can allow it in your browser, or type instead." : "We could not hear you. Please try again or type."; };
        rec.onend = () => { rec = null; mic.setAttribute("aria-pressed", "false"); const n = $("#micNote"); if (n && /Listening|سن رہا/.test(n.textContent)) n.textContent = ""; };
        try { rec.start(); } catch (e) { rec = null; } }; }
      $("#ph").onchange = async (e) => {
        const f = e.target.files[0]; e.target.value = ""; if (!f) return;
        if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { err(out, new Error("Please choose a JPG, PNG or WebP photo.")); return; }
        busy(out); try { const r = await call({ action: "visual", image: await shrink(f) }); out.innerHTML = note(r.message) + cards(r.results, r.message); say(r, false); } catch (x) { err(out, x); }
      };
    },
    quiz() { $("#qForm").onsubmit = async (e) => { e.preventDefault(); const f = new FormData(e.target), out = $("#out"); busy(out);
      try { const r = await call({ action: "quiz", answers: { concern: f.get("concern"), area: f.get("area"), budget: f.get("budget") } }); out.innerHTML = '<h3 class="sub">Your picks</h3>' + cards(r.results, r.message); say(r, false); } catch (x) { err(out, x); } }; },
    async foryou() {
      const out = $("#out"); busy(out);
      try { const recent = store.get("pc_recent", []); const r = await call({ action: "recommend", recent });
        out.innerHTML = note(r.message) + cards(r.results) + (!r.logged_in ? '<p class="fine"><button class="link" data-login>Log in</button> to use shopping memory.</p>' : !r.memory_on ? '<p class="fine"><a href="#memory" data-go="memory">Turn on shopping memory</a> for picks that suit you.</p>' : ""); } catch (x) { err(out, x); }
    },
    compare() { $("#cForm").onsubmit = async (e) => { e.preventDefault(); const ids = $$("input[name=cmp]:checked").map((i) => i.value), out = $("#out");
      if (ids.length < 2 || ids.length > 3) { err(out, new Error("Please choose two or three products.")); return; } busy(out);
      try { const r = await call({ action: "compare", ids });
        out.innerHTML = `<div class="ctable"><table><thead><tr><th></th>${r.products.map((p) => `<th scope="col"><a href="product.html?id=${encodeURIComponent(p.id)}">${esc(p.name)}</a></th>`).join("")}</tr></thead><tbody>${r.table.map((row) => `<tr><th scope="row">${esc(row.label)}</th>${row.values.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
          <ul class="pts">${r.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>${r.summary ? `<p class="aisum"><b>AI summary:</b> ${esc(r.summary)}</p>` : ""}`; speak(r.summary || r.points.join(" ")); } catch (x) { err(out, x); } }; },
    gift() { $("#gForm").onsubmit = async (e) => { e.preventDefault(); const f = new FormData(e.target), out = $("#out"); busy(out);
      try { const r = await call({ action: "gift", budget: f.get("budget"), concern: f.get("concern") });
        out.innerHTML = (r.suggestions.length ? r.suggestions.map((s, i) => `<h3 class="sub">Idea ${i + 1}: ${esc(money(s.total))}</h3><p class="fine">${esc(s.note)}</p>${cards(s.products)}`).join("") : '<p class="empty">' + esc(r.message) + "</p>")
          + (r.bundles.length ? '<h3 class="sub">Store bundles in your budget</h3>' + r.bundles.map((b) => `<p><b>${esc(b.name)}</b>: ${esc(money(b.bundle_price))} <span class="fine">(save ${esc(money(b.saving))})</span></p>`).join("") : "") + (r.suggestions.length ? note(r.message) : ""); } catch (x) { err(out, x); } }; },
    bundles() { $("#bForm").onsubmit = async (e) => { e.preventDefault(); const out = $("#out"); busy(out);
      try { const r = await call({ action: "bundles", product_id: new FormData(e.target).get("pid") });
        out.innerHTML = (r.bundles.length ? '<h3 class="sub">Store bundles</h3>' + r.bundles.map((b) => `<div class="dbox"><b>${esc(b.name)}</b> <span class="price">${esc(money(b.bundle_price))}</span> <span class="fine">instead of ${esc(money(b.normal_price))}</span><br>${b.products.map((p) => esc(p.name)).join(" + ")}</div>`).join("") : '<p class="fine">There is no store bundle for this product right now.</p>')
          + '<h3 class="sub">Pairs well with</h3>' + (r.pairings.length ? r.pairings.map((p) => `<div class="dbox"><b>${esc(p.product.name)}</b> ${esc(p.product.category)}<br><span class="fine">${esc(money(p.combined_price))} together, no discount. ${esc(p.product.reason)}</span></div>`).join("") : '<p class="fine">No pairing suggestions.</p>') + note(r.note); } catch (x) { err(out, x); } }; },
    ingredients() {
      const out = $("#out"), load = async (q) => { try { const r = await call({ action: "ingredients", name: q });
        out.innerHTML = '<p class="allergy">' + esc(r.allergen_note) + "</p>" + (r.ingredients.length ? r.ingredients.map((i) => `<div class="dbox"><b>${esc(i.name)}</b>${i.allergen ? ` <span class="tag">${esc(i.allergen)}</span>` : ""}<p>${esc(i.about)}</p><span class="fine">Found in: ${i.products.map((p) => `<a href="product.html?id=${encodeURIComponent(p.id)}">${esc(p.name)}</a>`).join(", ")}</span></div>`).join("") : '<p class="empty">No ingredient found.</p>') + note(r.note); } catch (x) { err(out, x); } };
      let tm; $("#iq").oninput = (e) => { clearTimeout(tm); tm = setTimeout(() => load(e.target.value.trim()), 300); }; busy(out); load("");
    },
    async memory() { await memoryView(); }
  };

  // ---------- shopping memory and reminders ----------
  async function memoryView() {
    const out = $("#out");
    if (!loggedIn()) { out.innerHTML = '<div class="dbox"><h3>Shopping memory</h3><p>Shopping memory lets us remember your skin-care choices to suggest better products. It is off until you agree, and you can view, switch off or delete it any time. You need an account to use it.</p><button class="btn" data-login>Log in or create account</button></div>'; return; }
    busy(out);
    let m; try { m = await call({ action: "memory_get" }); } catch (e) { err(out, e); return; }
    if (m.available === false) { out.innerHTML = '<p class="fine">' + esc(m.message) + "</p>"; return; }
    const P = m.prefs, C = window.__concerns || {}, lbl = { en: "English", ur: "اردو", roman: "Roman Urdu" };
    out.innerHTML = `<div class="dbox"><h3>Shopping memory is <b>${m.enabled ? "ON" : "OFF"}</b></h3>
      <p class="fine">We store only the choices below. We do not store your name, address, phone number or any health details in shopping memory.${m.consent_at ? " You agreed on " + esc(String(m.consent_at).slice(0, 10)) + "." : ""}</p>
      <form id="mForm" class="dform"><label class="opt"><input type="checkbox" name="enabled" ${m.enabled ? "checked" : ""}> I agree that PSORI CURE may remember these shopping choices to improve my recommendations.</label>
      <fieldset><legend>What are you interested in?</legend>${Object.entries(C).map(([k, l]) => `<label class="opt"><input type="checkbox" name="concerns" value="${esc(k)}" ${P.concerns.includes(k) ? "checked" : ""}> ${esc(l)}</label>`).join("")}</fieldset>
      <fieldset><legend>Product types you like</legend>${(m.categories || []).map((c) => `<label class="opt"><input type="checkbox" name="categories" value="${esc(c)}" ${P.categories.includes(c) ? "checked" : ""}> ${esc(c)}</label>`).join("")}</fieldset>
      <label>Budget limit (PKR, optional)<input name="budget_max" type="number" min="0" max="100000" step="100" value="${P.budget_max || ""}"></label>
      <label>Preferred language<select name="language">${Object.entries(lbl).map(([k, l]) => `<option value="${k}" ${P.language === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="opt"><input type="checkbox" name="reminder_optin" ${m.reminder_optin ? "checked" : ""}> I agree to receive shopping reminder emails (marketing consent). I can stop any time.</label>
      <p class="err" role="alert" id="mErr"></p><div class="btnrow"><button class="btn" type="submit">Save my choices</button><button class="btn ghost" type="button" id="mOff" ${m.enabled ? "" : "disabled"}>Turn memory off</button><button class="btn ghost" type="button" id="mDel">Delete everything</button></div></form></div>
      <div id="rem"></div>`;
    $("#mForm").onsubmit = async (e) => { e.preventDefault(); const f = new FormData(e.target), er = $("#mErr"); er.textContent = "";
      try { await call({ action: "memory_save", enabled: f.get("enabled") === "on", reminder_optin: f.get("reminder_optin") === "on", prefs: { concerns: f.getAll("concerns"), categories: f.getAll("categories"), budget_max: f.get("budget_max"), language: f.get("language") } }); toast("Saved."); memoryView(); } catch (x) { er.textContent = x.message; } };
    $("#mOff").onclick = async () => { try { await call({ action: "memory_disable" }); toast("Shopping memory is off. Your saved choices are kept until you delete them."); memoryView(); } catch (x) { toast(x.message); } };
    $("#mDel").onclick = async () => { if (!confirm("Delete your saved shopping choices and reminders?")) return; try { await call({ action: "memory_delete" }); toast("Deleted."); memoryView(); } catch (x) { toast(x.message); } };
    if (m.enabled && m.reminder_optin) reminders();
  }
  async function reminders() {
    const box = $("#rem"); if (!box) return;
    try { const r = await call({ action: "reminder_list" }), list = typeof PRODUCTS !== "undefined" ? PRODUCTS : [];
      box.innerHTML = `<div class="dbox"><h3>Shopping reminders</h3>${r.reminders.length ? r.reminders.map((x) => `<p>${esc(x.product_name)} on ${esc(x.remind_on)} <button class="link" data-rc="${esc(x.id)}">Cancel</button></p>`).join("") : '<p class="fine">No reminders yet.</p>'}
        <form id="rForm" class="dform"><label>Remind me about<select name="pid">${list.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select></label>
        <label>In<select name="days"><option value="14">2 weeks</option><option value="30" selected>1 month</option><option value="60">2 months</option></select></label><button class="btn" type="submit">Add reminder</button></form></div>`;
      $("#rForm").onsubmit = async (e) => { e.preventDefault(); const f = new FormData(e.target); try { const a = await call({ action: "reminder_add", product_id: f.get("pid"), days: f.get("days") }); toast(a.message); reminders(); } catch (x) { toast(x.message); } };
      $$("[data-rc]").forEach((b) => (b.onclick = async () => { try { await call({ action: "reminder_cancel", id: b.dataset.rc }); reminders(); } catch (x) { toast(x.message); } }));
    } catch (e) { box.innerHTML = '<p class="err">' + esc(e.message) + "</p>"; }
  }

  // photo: shrink before upload (smaller, faster)
  function shrink(file) {
    return new Promise((ok, no) => { const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => { const s = Math.min(1, 1024 / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok(c.toDataURL("image/jpeg", 0.82)); };
      img.onerror = () => { URL.revokeObjectURL(url); no(new Error("We could not read this photo.")); }; img.src = url; });
  }

  // ---------- page ----------
  function draw() {
    root.dir = LANG === "ur" ? "rtl" : "ltr"; root.lang = LANG === "ur" ? "ur" : "en";
    root.innerHTML = `<div class="dhead"><h1>${esc(t("title"))}</h1><p>${esc(t("intro"))}</p>
      <div class="langs" role="group" aria-label="Language">${[["en", "English"], ["ur", "اردو"], ["roman", "Roman Urdu"]].map(([k, l]) => `<button class="${LANG === k ? "on" : ""}" data-lang="${k}" aria-pressed="${LANG === k}">${l}</button>`).join("")}</div></div>
      <div class="tabs dtabs2" role="tablist">${TABS.map((k) => `<button role="tab" id="t-${k}" aria-selected="${tab === k}" class="${tab === k ? "on" : ""}" data-tab="${k}">${esc(t(k))}</button>`).join("")}</div>
      <section class="dpanel" role="tabpanel" aria-labelledby="t-${tab}">${views[tab]()}</section>`;
    run[tab]();
  }
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab],[data-lang],[data-dadd],[data-login],[data-go]"); if (!b) return;
    if (b.dataset.tab || b.dataset.go) { tab = b.dataset.tab || b.dataset.go; location.hash = tab; draw(); window.scrollTo({ top: 0 }); }
    else if (b.dataset.lang) { LANG = b.dataset.lang; store.set("pc_dlang", LANG); draw(); }
    else if (b.dataset.dadd) { const p = prod(b.dataset.dadd); if (p) { const n = addToCart(p, 1); if (n) toast(p.name + " added to cart"); } }
    else if (b.dataset.login) { const a = document.getElementById("acctOpen"); if (a) a.click(); }
  });
  try { speechSynthesis.getVoices(); } catch (e) {}
  window.addEventListener("hashchange", () => { const h = location.hash.replace("#", ""); if (TABS.includes(h) && h !== tab) { tab = h; draw(); } });
  let wasIn = loggedIn(); setInterval(() => { const n = loggedIn(); if (n !== wasIn) { wasIn = n; if (tab === "memory") draw(); } }, 1500);

  Promise.all([productsReady, window.waReady || Promise.resolve(), fetch("/api/ai-shop").then((r) => r.json()).catch(() => null)]).then(([, , info]) => {
    window.__concerns = Object.fromEntries(((info && info.concerns) || []).map((c) => [c.key, c.label]));
    draw();
  });
})();
