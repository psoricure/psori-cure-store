// PSORI CURE shop assistant: free, no API key. Answers in English, Urdu and Roman Urdu
// using the live product data (PRODUCTS from the database). Other languages: points to WhatsApp.
(function () {
  if (typeof window !== "undefined") { if (window.__pcChat) return; window.__pcChat = true; }

  var L = {
    en: {
      hello: "Hello! 👋 I'm the PSORI CURE assistant. Ask me about our products, prices, delivery or your order. You can write in English, Urdu or Roman Urdu.",
      thanks: "You're welcome! Anything else I can help with?",
      doctor: "I'm sorry you're dealing with that. Our products are skincare, not medicine. For bleeding, infection, fever, pain, a fast-spreading rash, or for a baby or child, please see a doctor or dermatologist.",
      delivery: "Delivery charges (if any) are shown in your cart before you place the order. For delivery time to your city, message us on WhatsApp.",
      payment: "Payment is cash on delivery: you pay when your order arrives.",
      track: "You can track your order with your order number and phone number.",
      trackBtn: "Track my order",
      contact: "Message us on WhatsApp and we will reply.",
      priceAll: "Our prices:",
      price: "{name} costs {price}.",
      suggest: "These may suit you:",
      none: "I couldn't find an exact match. Try words like itching, scalp, bath, dry skin, or a product name, or message us on WhatsApp.",
      other: "I can answer in English, Urdu and Roman Urdu. For other languages, please message us on WhatsApp.",
      ingr: "Ingredients of {name}:", howto: "How to use {name}:", prec: "Precautions for {name}:",
      about: "{name} (PKR {price}): {desc}",
      inStock: "{name} is in stock.", outStock: "{name} is out of stock.", unkStock: "Please message us on WhatsApp to confirm availability of {name}.",
      view: "View", add: "Add to cart", out: "Out of stock", wa: "Chat on WhatsApp", title: "Chat with us", ph: "Type your question…", send: "Send", close: "Close",
      chips: ["Itchy skin", "Prices", "Delivery", "Track order"], waText: "Hello PSORI CURE, I have a question about your products."
    },
    ur: {
      hello: "السلام علیکم! 👋 میں PSORI CURE کا اسسٹنٹ ہوں۔ آپ ہماری مصنوعات، قیمتوں، ڈیلیوری یا اپنے آرڈر کے بارے میں پوچھ سکتے ہیں۔ آپ انگلش، اردو یا رومن اردو میں لکھ سکتے ہیں۔",
      thanks: "آپ کا شکریہ! کیا میں آپ کی کوئی اور مدد کر سکتا ہوں؟",
      doctor: "آپ کی تکلیف جان کر افسوس ہوا۔ ہماری مصنوعات اسکن کیئر ہیں، دوا نہیں۔ خون بہنے، انفیکشن، بخار، درد، تیزی سے پھیلتے دانوں یا بچے کے لیے براہِ کرم ڈاکٹر یا ڈرمیٹولوجسٹ سے رجوع کریں۔",
      delivery: "ڈیلیوری چارجز (اگر ہوں) آرڈر سے پہلے کارٹ میں نظر آ جاتے ہیں۔ اپنے شہر میں ڈیلیوری کے وقت کے لیے ہمیں واٹس ایپ پر پیغام کریں۔",
      payment: "ادائیگی کیش آن ڈیلیوری ہے: آرڈر ملنے پر آپ ادائیگی کرتے ہیں۔",
      track: "اپنا آرڈر نمبر اور فون نمبر لکھ کر آرڈر ٹریک کریں۔",
      trackBtn: "آرڈر ٹریک کریں",
      contact: "واٹس ایپ پر ہمیں پیغام کریں، ہم جواب دیں گے۔",
      priceAll: "ہماری قیمتیں:",
      price: "{name} کی قیمت {price} ہے۔",
      suggest: "یہ مصنوعات آپ کے لیے مناسب ہو سکتی ہیں:",
      none: "مجھے مکمل مطابقت نہیں ملی۔ خارش، سر، نہانے، خشک جلد یا مصنوعات کا نام لکھ کر دیکھیں، یا واٹس ایپ پر پیغام کریں۔",
      other: "میں انگلش، اردو اور رومن اردو میں جواب دے سکتا ہوں۔ دوسری زبانوں کے لیے براہِ کرم واٹس ایپ پر پیغام کریں۔",
      ingr: "{name} کے اجزاء:", howto: "{name} استعمال کرنے کا طریقہ:", prec: "{name} کے لیے احتیاط:",
      about: "{name} (PKR {price}): {desc}",
      inStock: "{name} دستیاب ہے۔", outStock: "{name} اسٹاک میں نہیں ہے۔", unkStock: "{name} کی دستیابی کی تصدیق کے لیے واٹس ایپ پر پیغام کریں۔",
      view: "دیکھیں", add: "کارٹ میں ڈالیں", out: "اسٹاک ختم", wa: "واٹس ایپ پر بات کریں", title: "ہم سے بات کریں", ph: "اپنا سوال لکھیں…", send: "بھیجیں", close: "بند کریں",
      chips: ["خارش", "قیمتیں", "ڈیلیوری", "آرڈر ٹریک"], waText: "Hello PSORI CURE, I have a question about your products."
    },
    ru: {
      hello: "Assalam o Alaikum! 👋 Main PSORI CURE ka assistant hoon. Aap products, qeemat, delivery ya apne order ke baare mein pooch sakte hain. English, Urdu ya Roman Urdu mein likh sakte hain.",
      thanks: "Shukriya! Kya main aur madad kar sakta hoon?",
      doctor: "Aap ki takleef sun kar afsos hua. Hamare products skincare hain, dawa nahi. Khoon behne, infection, bukhar, dard, tezi se phailte daane, ya bachay ke liye baraye meherbani doctor ya dermatologist se rujoo karein.",
      delivery: "Delivery charges (agar hon) order se pehle cart mein nazar aa jate hain. Apne shehar mein delivery ke waqt ke liye WhatsApp par message karein.",
      payment: "Payment cash on delivery hai: order milne par aap payment karte hain.",
      track: "Apna order number aur phone number likh kar order track karein.",
      trackBtn: "Order track karein",
      contact: "WhatsApp par hamein message karein, hum jawab denge.",
      priceAll: "Hamari qeematein:",
      price: "{name} ki qeemat {price} hai.",
      suggest: "Ye products aap ke liye munasib ho sakte hain:",
      none: "Mujhe exact match nahi mila. Kharish, baal, nahana, khushk jild ya product ka naam likh kar dekhein, ya WhatsApp par message karein.",
      other: "Main English, Urdu aur Roman Urdu mein jawab de sakta hoon. Doosri zubanon ke liye WhatsApp par message karein.",
      ingr: "{name} ke ajza:", howto: "{name} istemal karne ka tareeqa:", prec: "{name} ke liye ehtiyat:",
      about: "{name} (PKR {price}): {desc}",
      inStock: "{name} mojood hai.", outStock: "{name} stock mein nahi hai.", unkStock: "{name} ki availability confirm karne ke liye WhatsApp par message karein.",
      view: "Dekhein", add: "Cart mein daalein", out: "Stock khatam", wa: "WhatsApp par baat karein", title: "Hum se baat karein", ph: "Apna sawaal likhein…", send: "Bhejein", close: "Band karein",
      chips: ["Kharish", "Qeemat", "Delivery", "Order track"], waText: "Hello PSORI CURE, I have a question about your products."
    }
  };

  // ---------- language ----------
  var RU_WORDS = /(^|\s)(kya|kaise|kaisay|kaisi|hai|hain|ho|hoga|mujhe|mujhay|mjhe|chahiye|chahye|chahiyay|kharish|khujli|baal|qeemat|keemat|kitna|kitni|kitne|nahi|nahin|shukriya|aap|ap|ka|ki|ke|mein|se|ko|lagana|lagaun|istemal|istamal|nahana|khushk|khushki|jild|chehra|daane|dane|kab|kahan|bhi|aur|bata|batao|bataiye|dawa|assalam|salam|aoa)(\s|$)/;
  function detect(t) {
    if (/[؀-ۿ]/.test(t)) return "ur";
    if (RU_WORDS.test(t)) return "ru";
    if (/[^\u0000-ɏ -⯿\uD800-\uDFFF]/.test(t) && !/[a-z]/i.test(t)) return "other";
    return "en";
  }
  function norm(t) { return String(t || "").toLowerCase().replace(/[ً-ٟ]/g, "").replace(/[،؟?!.,;:()"']/g, " ").replace(/\s+/g, " ").trim(); }

  // ---------- intents ----------
  var R = {
    doctor: /bleed|blood|infect|\bpus\b|fever|\bpain|swell|\bbaby|child|infant|toddler|khoon|bukhar|dard|bacha|bachay|bachon|sojan|خون|بخار|درد|بچہ|بچے|بچوں|انفیکشن|سوجن|پیپ/,
    hello: /^(hi|hii|hello|hey|salam|salaam|assalam|assalamualaikum|aoa|السلام|سلام|ہیلو|ہائے)/,
    thanks: /thank|shukriya|shukria|jazak|شکریہ|مہربانی/,
    track: /track|order status|where is my order|my order|order kahan|parcel|ٹریک|آرڈر کہاں|پارسل/,
    delivery: /deliver|shipping|courier|\bship\b|kab tak|kitne din|ڈیلیوری|شپنگ|کورئیر|کتنے دن/,
    payment: /\bpay|\bcod\b|cash|easypaisa|jazzcash|\bcard\b|paisay|ادائیگی|پیسے|کیش|ایزی پیسہ|جاز کیش/,
    contact: /contact|whatsapp|\bcall\b|phone|helpline|رابطہ|واٹس|فون/,
    price: /price|cost|\brate\b|how much|qeemat|keemat|kitna|kitni|kitne|قیمت|کتنا|کتنی|کتنے|ریٹ/,
    ingr: /ingredient|made of|contain|ajza|ajzaa|اجزا/,
    howto: /how (to|do i) use|how to apply|\bapply|usage|directions|istemal|istamal|lagana|lagao|lagaun|lagani|kaise use|استعمال|لگانا|لگاؤ|لگاوں|طریقہ/,
    prec: /precaution|side effect|\bsafe|allerg|ehtiyat|ehtiyaat|nuksan|احتیاط|نقصان|الرجی/,
    stock: /\bstock|available|availability|dastiyab|mojood|maujood|دستیاب|موجود|اسٹاک/
  };
  var NEED = [
    { re: /itch|kharish|khujli|kharash|خارش|کھجلی/, ids: ["soaking-solution", "psoriolio"] },
    { re: /scalp|hair|baal|dandruff|بال|سر\b/, ids: ["psoriolio"] },
    { re: /dry|dryness|rough|khushk|khushki|خشک|خشکی/, ids: ["psoriolio", "naval-oil", "soaking-solution"] },
    { re: /bath|soak|\btub\b|nahana|nahane|nahan|نہا|باتھ|غسل/, ids: ["soaking-solution"] },
    { re: /face|acne|oily|pimple|chehra|chehre|daane|\bdane\b|mud|mask|multani|چہر|دانے|ملتانی|مٹی|ماسک/, ids: ["fullers-earth"] },
    { re: /navel|naval|naaf|nabhi|ناف/, ids: ["naval-oil"] },
    { re: /body|\bskin\b|jild|جلد|بدن/, ids: ["psoriolio", "soaking-solution"] }
  ];
  var BYNAME = {
    "naval-oil": /naval|navel|naaf|nabhi|ناف/,
    "psoriolio": /psoriolio|hair.{0,8}body|body.{0,8}oil|پسوریولیو/,
    "fullers-earth": /fuller|multani|mud mask|mitti|فلر|ملتانی|مٹی/,
    "soaking-solution": /soaking|anti.?itching|bath solution|نہانے کا|سوکنگ/
  };
  var STOP = /^(the|and|for|with|you|your|are|have|what|which|any|can|please|about|from|that|this|need|want|product|products|show|tell|give|best|good|hai|hain|aur|mujhe|chahiye|kya)$/;

  function fill(s, o) { return String(s).replace(/\{(\w+)\}/g, function (_, k) { return o[k] == null ? "" : o[k]; }); }
  function pk(n) { return "PKR " + Number(n).toLocaleString("en-PK", { maximumFractionDigits: 2 }); }

  // reply(text, products) -> { lang, text, ids, link }
  function reply(raw, products) {
    var list = Array.isArray(products) ? products : [];
    var byId = {}; list.forEach(function (p) { byId[p.id] = p; });
    var t = norm(raw), lang = detect(t), S = L[lang === "other" ? "en" : lang];
    var out = function (txt, ids, link) { return { lang: lang, text: txt, ids: ids || [], link: link || null }; };
    if (!t) return out(S.hello);
    if (lang === "other") return out(L.en.other);
    if (R.doctor.test(t)) return out(S.doctor);

    // named product?
    var named = null;
    list.forEach(function (p) {
      if (named) return;
      var re = BYNAME[p.id];
      if ((re && re.test(t)) || (p.name && t.indexOf(norm(p.name)) > -1)) named = p;
    });
    if (named) {
      var n = named.name;
      if (R.ingr.test(t)) return out(fill(S.ingr, { name: n }) + "\n" + ((named.ingredients || []).join(", ") || "—"), [named.id]);
      if (R.howto.test(t)) return out(fill(S.howto, { name: n }) + "\n" + (named.howTo || named.howToNote || L.en.contact), [named.id]);
      if (R.prec.test(t)) return out(fill(S.prec, { name: n }) + "\n" + (named.precautions || "—"), [named.id]);
      if (R.stock.test(t)) return out(named.stock === 0 ? fill(S.outStock, { name: n }) : named.stock > 0 ? fill(S.inStock, { name: n }) : fill(S.unkStock, { name: n }), [named.id]);
      if (R.price.test(t)) return out(fill(S.price, { name: n, price: pk(named.price) }), [named.id]);
      return out(fill(S.about, { name: n, price: Number(named.price).toLocaleString("en-PK"), desc: named.description || "" }), [named.id]);
    }

    if (R.track.test(t)) return out(S.track, [], { href: "index.html#track", label: S.trackBtn });
    if (R.delivery.test(t)) return out(S.delivery);
    if (R.payment.test(t)) return out(S.payment);

    // need-based suggestions
    var ids = [];
    NEED.forEach(function (n) { if (n.re.test(t)) n.ids.forEach(function (id) { if (byId[id] && ids.indexOf(id) < 0) ids.push(id); }); });
    var m = t.match(/(?:under|below|less than|within|upto|up to|kam|se kam|tak|سے کم)\D{0,6}(\d{3,6})/) || t.match(/(\d{3,6})\s*(?:se kam|tak|or less|سے کم)/);
    var max = m ? Number(m[1] || m[2]) : 0;
    if (!ids.length) { // generic words against name, category, description
      var words = t.split(/[^a-z0-9]+/).filter(function (w) { return w.length > 2 && !STOP.test(w) && !/^\d+$/.test(w); });
      [function (p) { return (p.name + " " + p.category).toLowerCase(); }, function (p) { return (p.description || "").toLowerCase(); }].forEach(function (hayOf) {
        if (ids.length) return;
        list.forEach(function (p) { var hay = hayOf(p); if (words.some(function (w) { return hay.indexOf(w) > -1; })) ids.push(p.id); });
      });
    }
    if (max) ids = (ids.length ? ids : list.map(function (p) { return p.id; })).filter(function (id) { return byId[id] && Number(byId[id].price) <= max; });
    if (ids.length && !(R.price.test(t) && !NEED.some(function (n) { return n.re.test(t); }) && !max)) return out(S.suggest, ids.slice(0, 4));
    if (R.price.test(t)) return out(S.priceAll + "\n" + list.map(function (p) { return "• " + p.name + ": " + pk(p.price); }).join("\n"), list.map(function (p) { return p.id; }));
    if (R.contact.test(t)) return out(S.contact);
    if (R.thanks.test(t)) return out(S.thanks);
    if (R.hello.test(t)) return out(S.hello);
    return out(S.none);
  }

  if (typeof document === "undefined") { if (typeof module !== "undefined") module.exports = { reply: reply, L: L }; return; }

  // ---------- chat window ----------
  var E = function (s) { return typeof esc === "function" ? esc(s) : String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var products = function () { return typeof PRODUCTS !== "undefined" ? PRODUCTS : []; };
  var waLink = function () { return typeof wa === "function" ? wa(L.en.waText) : "https://wa.me/"; };

  var css = document.createElement("style");
  css.textContent =
    "#pcChat{position:fixed;right:18px;bottom:160px;width:min(92vw,370px);height:min(70vh,520px);background:#0c0c0c;border:1px solid #c9a43a;border-radius:14px;display:flex;flex-direction:column;z-index:9999;box-shadow:0 12px 40px rgba(0,0,0,.6);color:#f2ead8;font:14px/1.45 inherit}" +
    "#pcChat[hidden]{display:none}#pcChat .ch{display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-bottom:1px solid #2b2b2b;color:#e0bf55;font-weight:600}" +
    "#pcChat .ch button{background:none;border:0;color:#e0bf55;font-size:20px;cursor:pointer}#pcChat .cm{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:10px}" +
    "#pcChat .b{max-width:88%;padding:9px 12px;border-radius:12px;white-space:pre-wrap;word-wrap:break-word}#pcChat .bot{background:#1a1a1a;align-self:flex-start}#pcChat .me{background:#c9a43a;color:#111;align-self:flex-end}" +
    "#pcChat .rtl{direction:rtl;text-align:right}#pcChat .pc{display:flex;gap:10px;background:#141414;border:1px solid #2b2b2b;border-radius:10px;padding:8px;align-self:stretch}" +
    "#pcChat .pc img{width:56px;height:56px;object-fit:cover;border-radius:8px}#pcChat .pc .i{flex:1;min-width:0}#pcChat .pc strong{display:block;font-size:13px}#pcChat .pc span{color:#e0bf55;font-size:13px}" +
    "#pcChat .pc .a{display:flex;gap:6px;margin-top:6px}#pcChat .pc .a a,#pcChat .pc .a button,#pcChat .lk{font-size:12px;padding:5px 9px;border-radius:7px;border:1px solid #c9a43a;background:none;color:#e0bf55;cursor:pointer;text-decoration:none;display:inline-block}" +
    "#pcChat .pc .a button[data-add]{background:#c9a43a;color:#111}#pcChat .pc .a button[disabled]{opacity:.5;cursor:not-allowed}" +
    "#pcChat .cc{display:flex;gap:6px;flex-wrap:wrap;padding:0 12px 8px}#pcChat .cc button{font-size:12px;padding:5px 10px;border-radius:99px;border:1px solid #444;background:none;color:#f2ead8;cursor:pointer}" +
    "#pcChat form{display:flex;gap:6px;padding:10px;border-top:1px solid #2b2b2b}#pcChat input{flex:1;background:#141414;border:1px solid #333;border-radius:8px;padding:9px;color:#f2ead8;min-width:0}" +
    "#pcChat form button{background:#c9a43a;color:#111;border:0;border-radius:8px;padding:0 14px;font-weight:600;cursor:pointer}#pcChat .cw{display:block;text-align:center;padding:8px;border-top:1px solid #2b2b2b;color:#e0bf55;text-decoration:none;font-size:13px}";
  document.head.appendChild(css);

  var box = document.createElement("div"); box.id = "pcChat"; box.hidden = true; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Chat");
  box.innerHTML = '<div class="ch"><span id="pcT">' + L.en.title + '</span><button type="button" id="pcX" aria-label="Close">×</button></div><div class="cm" id="pcM" aria-live="polite"></div><div class="cc" id="pcC"></div>' +
    '<form id="pcF"><input id="pcI" autocomplete="off" maxlength="300" placeholder="' + L.en.ph + '" aria-label="Your message"><button type="submit">' + L.en.send + '</button></form><a class="cw" id="pcW" target="_blank" rel="noopener">' + L.en.wa + '</a>';
  document.body.appendChild(box);
  var M = box.querySelector("#pcM"), I = box.querySelector("#pcI"), C = box.querySelector("#pcC");
  box.querySelector("#pcW").href = waLink();

  function say(txt, who, lang) { var d = document.createElement("div"); d.className = "b " + who + (lang === "ur" && who === "bot" ? " rtl" : ""); d.textContent = txt; M.appendChild(d); M.scrollTop = M.scrollHeight; }
  function card(p, lang) {
    var S = L[lang === "other" ? "en" : lang], off = p.stock === 0, d = document.createElement("div"); d.className = "pc";
    d.innerHTML = '<img src="' + E(p.image) + '" alt=""><div class="i"><strong>' + E(p.name) + '</strong><span>' + E(pk(p.price)) + '</span><div class="a"><a href="product.html?id=' + E(p.id) + '">' + S.view + '</a><button type="button" data-add="' + E(p.id) + '"' + (off ? " disabled" : "") + '>' + (off ? S.out : S.add) + '</button></div></div>';
    M.appendChild(d);
  }
  function chips(lang) {
    var S = L[lang === "other" ? "en" : lang], q = { en: ["I have itchy skin", "What are your prices?", "Delivery", "Track my order"], ur: ["مجھے خارش ہے", "قیمتیں کیا ہیں؟", "ڈیلیوری", "آرڈر ٹریک"], ru: ["Mujhe kharish hai", "Qeemat kya hai?", "Delivery", "Order track"] }[lang === "other" ? "en" : lang];
    C.innerHTML = ""; S.chips.forEach(function (c, i) { var b = document.createElement("button"); b.type = "button"; b.textContent = c; b.onclick = function () { ask(q[i]); }; C.appendChild(b); });
  }
  function ui(lang) { var S = L[lang === "other" ? "en" : lang]; box.querySelector("#pcT").textContent = S.title; I.placeholder = S.ph; box.querySelector("form button").textContent = S.send; box.querySelector("#pcW").textContent = S.wa; box.dir = lang === "ur" ? "rtl" : "ltr"; }
  function ask(txt) {
    txt = String(txt || "").trim(); if (!txt) return;
    say(txt, "me"); I.value = "";
    var r = reply(txt, products()); ui(r.lang);
    say(r.text, "bot", r.lang);
    var byId = {}; products().forEach(function (p) { byId[p.id] = p; });
    r.ids.forEach(function (id) { if (byId[id]) card(byId[id], r.lang); });
    if (r.link) { var a = document.createElement("a"); a.className = "lk"; a.href = r.link.href; a.textContent = r.link.label; M.appendChild(a); }
    chips(r.lang); M.scrollTop = M.scrollHeight;
  }
  function open(show) {
    box.hidden = !show;
    if (show) { if (!M.children.length) { say(L.en.hello, "bot"); chips("en"); } I.focus(); }
  }
  box.querySelector("#pcX").onclick = function () { open(false); };
  box.querySelector("#pcF").onsubmit = function (e) { e.preventDefault(); ask(I.value); };
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !box.hidden) open(false); });

  var btn = document.getElementById("aiBtn");
  if (btn) { btn.textContent = "Ask us"; btn.onclick = function (e) { if (e && e.preventDefault) e.preventDefault(); var old = document.getElementById("aiPanel"); if (old) old.hidden = true; open(box.hidden); }; }
})();
