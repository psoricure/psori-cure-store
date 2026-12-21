// PSORI CURE shop assistant: free, no API key. Answers in English, Urdu, Roman Urdu and Chinese on its own; any other language is translated through the free MyMemory service
// using the live product data (PRODUCTS from the database). Other languages: points to WhatsApp.
(function () {
  if (typeof window !== "undefined") { if (window.__pcChat) return; window.__pcChat = true; }

  var L = {
    en: {
      howru: "I'm doing well, thank you! How can I help you with our skincare products today?",
      who: "I'm the PSORI CURE shop assistant. I can help with products, prices, delivery and your order.",
      bye: "Thank you for visiting PSORI CURE. Take care!",
      okay: "Great! Anything else I can help with?",
      hello: "Hello! 👋 I'm the PSORI CURE assistant. Ask me about our products, prices, delivery or your order. You can write in any language, such as English, Urdu, Chinese, Arabic, Italian, Turkish or Russian.",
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
      other: "Sorry, I couldn't translate that right now. Please try again in English, or message us on WhatsApp.",
      ingr: "Ingredients of {name}:", howto: "How to use {name}:", prec: "Precautions for {name}:",
      about: "{name} (PKR {price}): {desc}",
      inStock: "{name} is in stock.", outStock: "{name} is out of stock.", unkStock: "Please message us on WhatsApp to confirm availability of {name}.",
      view: "View", add: "Add to cart", out: "Out of stock", wa: "Chat on WhatsApp", title: "Chat with us", ph: "Type your question…", send: "Send", close: "Close",
      chips: ["Itchy skin", "Prices", "Delivery", "Track order"], waText: "Hello PSORI CURE, I have a question about your products."
    },
    ur: {
      howru: "میں ٹھیک ہوں، شکریہ! آج میں آپ کی اسکن کیئر مصنوعات کے بارے میں کیسے مدد کر سکتا ہوں؟",
      who: "میں PSORI CURE کا شاپ اسسٹنٹ ہوں۔ میں مصنوعات، قیمتوں، ڈیلیوری اور آپ کے آرڈر میں مدد کر سکتا ہوں۔",
      bye: "PSORI CURE آنے کا شکریہ۔ اپنا خیال رکھیں!",
      okay: "ٹھیک ہے! کیا میں کوئی اور مدد کر سکتا ہوں؟",
      hello: "السلام علیکم! 👋 میں PSORI CURE کا اسسٹنٹ ہوں۔ آپ ہماری مصنوعات، قیمتوں، ڈیلیوری یا اپنے آرڈر کے بارے میں پوچھ سکتے ہیں۔ آپ انگلش، اردو، رومن اردو یا چینی (中文) میں لکھ سکتے ہیں۔",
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
      other: "میں انگلش، اردو، رومن اردو اور چینی میں جواب دے سکتا ہوں۔ دوسری زبانوں کے لیے براہِ کرم واٹس ایپ پر پیغام کریں۔",
      ingr: "{name} کے اجزاء:", howto: "{name} استعمال کرنے کا طریقہ:", prec: "{name} کے لیے احتیاط:",
      about: "{name} (PKR {price}): {desc}",
      inStock: "{name} دستیاب ہے۔", outStock: "{name} اسٹاک میں نہیں ہے۔", unkStock: "{name} کی دستیابی کی تصدیق کے لیے واٹس ایپ پر پیغام کریں۔",
      view: "دیکھیں", add: "کارٹ میں ڈالیں", out: "اسٹاک ختم", wa: "واٹس ایپ پر بات کریں", title: "ہم سے بات کریں", ph: "اپنا سوال لکھیں…", send: "بھیجیں", close: "بند کریں",
      chips: ["خارش", "قیمتیں", "ڈیلیوری", "آرڈر ٹریک"], waText: "Hello PSORI CURE, I have a question about your products."
    },
    ru: {
      howru: "Main theek hoon, shukriya! Aaj main aap ki skincare products ke baare mein kaise madad kar sakta hoon?",
      who: "Main PSORI CURE ka shop assistant hoon. Main products, qeemat, delivery aur aap ke order mein madad kar sakta hoon.",
      bye: "PSORI CURE aane ka shukriya. Apna khayal rakhein!",
      okay: "Theek hai! Kya main aur madad kar sakta hoon?",
      hello: "Assalam o Alaikum! 👋 Main PSORI CURE ka assistant hoon. Aap products, qeemat, delivery ya apne order ke baare mein pooch sakte hain. English, Urdu, Roman Urdu ya Chinese (中文) mein likh sakte hain.",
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
      other: "Main English, Urdu, Roman Urdu aur Chinese mein jawab de sakta hoon. Doosri zubanon ke liye WhatsApp par message karein.",
      ingr: "{name} ke ajza:", howto: "{name} istemal karne ka tareeqa:", prec: "{name} ke liye ehtiyat:",
      about: "{name} (PKR {price}): {desc}",
      inStock: "{name} mojood hai.", outStock: "{name} stock mein nahi hai.", unkStock: "{name} ki availability confirm karne ke liye WhatsApp par message karein.",
      view: "Dekhein", add: "Cart mein daalein", out: "Stock khatam", wa: "WhatsApp par baat karein", title: "Hum se baat karein", ph: "Apna sawaal likhein…", send: "Bhejein", close: "Band karein",
      chips: ["Kharish", "Qeemat", "Delivery", "Order track"], waText: "Hello PSORI CURE, I have a question about your products."
    },
    zh: {
      howru: "我很好，谢谢！今天有什么护肤产品方面的问题可以帮您吗？",
      who: "我是 PSORI CURE 的购物助手，可以帮您了解产品、价格、配送和订单。",
      bye: "感谢光临 PSORI CURE，祝您愉快！",
      okay: "好的！还有什么可以帮您的吗？",
      hello: "您好！👋 我是 PSORI CURE 的智能助手。您可以咨询产品、价格、配送或订单问题。支持英语、乌尔都语、罗马乌尔都语和中文。",
      thanks: "不客气！还有什么可以帮您的吗？",
      doctor: "很抱歉听到您的情况。我们的产品是护肤品，不是药品。如有出血、感染、发烧、疼痛、皮疹快速扩散，或者是婴儿、儿童使用，请及时就医或咨询皮肤科医生。",
      delivery: "运费（如有）会在下单前显示在购物车中。如需了解送到您所在城市的时间，请通过 WhatsApp 联系我们。",
      payment: "付款方式为货到付款：收到订单时再付款。",
      track: "请输入订单号和手机号来查询订单。",
      trackBtn: "查询订单",
      contact: "请通过 WhatsApp 联系我们，我们会回复您。",
      priceAll: "我们的价格：",
      price: "{name} 的价格是 {price}。",
      suggest: "这些产品可能适合您：",
      none: "没有找到完全匹配的结果。请试试：痒、头皮、洗澡、干燥、或产品名称，也可以通过 WhatsApp 联系我们。",
      other: "Sorry, I couldn't translate that right now. Please try again in English, or message us on WhatsApp.",
      ingr: "{name} 的成分：", howto: "{name} 的使用方法：", prec: "{name} 的注意事项：",
      about: "{name}（PKR {price}）：{desc}",
      inStock: "{name} 有货。", outStock: "{name} 暂时缺货。", unkStock: "请通过 WhatsApp 联系我们确认 {name} 是否有货。",
      view: "查看", add: "加入购物车", out: "已售罄", wa: "WhatsApp 联系我们", title: "在线咨询", ph: "请输入您的问题…", send: "发送", close: "关闭",
      chips: ["皮肤痒", "价格", "配送", "查询订单"], waText: "Hello PSORI CURE, I have a question about your products."
    }
  };

  // ---------- language ----------
  var RU_STRONG = /(^|\s)(kya|kaise|kaisay|kaisi|hai|hain|hoga|mujhe|mujhay|mjhe|chahiye|chahye|chahiyay|kharish|khujli|baal|qeemat|keemat|kitna|kitni|kitne|nahi|nahin|shukriya|aap|lagana|lagaun|istemal|istamal|nahana|khushk|khushki|jild|chehra|daane|bata|batao|bataiye|assalam|salam|aoa|kaun|tum|tumhara|apka|aapka|haal|acha|accha|theek|thik|alvida|hafiz|shukar|bilkul|kesi|kese|kesa|kc|kia|kiya|ky|hu|hun|hoon|hn|krna|karna|karo|kro|nai|thk|bht|bohat|boht|bohot|shukria|sukriya|mera|meri|mere|yar|yaar|chaiye|milta|milega|kidhar|kaha|konsa|kaunsa|wala|wali|sahi|abhi|lekin|magar|achi|achha|kuch|kch)(\s|$)/;
  var RU_SALAM = /(^|\s)(a?s+a?lam\w*|asalam\w*|aoa|slam|salaam\w*)(\s|$)/;
  var RU_WEAK = /(^|\s)(ho|ka|ki|ke|mein|se|ko|ap|aur|bhi|kab|kahan|dane|dawa)(?=\s|$)/g;
  var RU_WORDS = { test: function (t) { return RU_STRONG.test(t) || RU_SALAM.test(t) || (t.match(RU_WEAK) || []).length >= 2; } };
  function detect(t) {
    if (/[\u4e00-\u9fff]/.test(t)) return "zh";
    if (/[\u0600-\u06FF]/.test(t)) return "ur";
    if (RU_WORDS.test(t)) return "ru";
    if (/[^\u0000-ɏ -⯿\uD800-\uDFFF]/.test(t) && !/[a-z]/i.test(t)) return "other";
    return "en";
  }
  function norm(t) { return String(t || "").toLowerCase().replace(/[\u064B-\u065F]/g, "").replace(/[،؟?!.,;:()"']/g, " ").replace(/\s+/g, " ").trim(); }


  // ---------- other languages: translate -> answer in English -> translate back ----------
  var ENG = /(^|[^a-z])(the|is|are|does|did|can|could|would|how|what|where|when|why|which|who|my|your|you|we|with|have|has|need|want|please|hi|hello|hey|thanks|thank|ok|okay|help|best|good|buy|bye|goodbye|great|nice|fine|sure|yes|under|below|less|than|cheap|cheaper|budget|about|any|some|tell|show)([^a-z]|$)/;
  var ENG_DOMAIN = /(^|[^a-z])(price|prices|cost|oil|mask|naval|navel|psoriolio|fuller|fullers|soaking|solution|itch|itching|itchy|scalp|dry|skin|face|bath|delivery|shipping|track|stock|cod|cash|product|products|cart|whatsapp)([^a-z]|$)/;
  var URDU_ONLY = /[ٹڈڑںےہھۓ]/;
  // Latin-script languages we translate (Italian, Spanish, French, German, Portuguese, Turkish...): only when there is real evidence,
  // so Roman Urdu with unusual spelling is never sent to the translator by mistake.
  var FOREIGN_LATIN = /[ñáéíóúàèìòùâêîôûäöüßçşğıãõœ]|(^|\s)(ciao|buongiorno|buonasera|grazie|prego|quanto|costa|prezzo|vorrei|voglio|ordine|spedizione|consegna|pelle|prurito|aiuto|salve|hola|gracias|cuanto|cuesta|precio|quiero|necesito|tengo|pedido|piel|ayuda|buenos|buenas|bonjour|merci|combien|prix|veux|besoin|commande|livraison|peau|aide|bonsoir|hallo|danke|bitte|wie|viel|kostet|preis|ich|brauche|bestellung|lieferung|haut|juckreiz|hilfe|guten|ola|obrigado|obrigada|custa|preco|quero|preciso|entrega|pele|coceira|ajuda|merhaba|tesekkur|fiyat|nedir|istiyorum|siparis|kargo|cilt|yardim|gunaydin|dank|goedemorgen|hoeveel|prijs|dziekuje|czesc|ile|cena|selamat|terima|berapa|harga)(\s|$)/;
  function needsMT(raw) {
    var t = norm(raw);
    if (!/[^\s\d\u0000-\u002F\u003A-\u0040\u005B-\u0060\u007B-\u00BF\u2000-\u2BFF\uD800-\uDFFF]/.test(t)) return false; // no letters
    if (/[\u4e00-\u9fff]/.test(t)) return false;                // Chinese is built in
    if (/[\u0600-\u06FF]/.test(t)) return !URDU_ONLY.test(t);          // Arabic script: Urdu has own letters, else Arabic/Persian...
    if (/[^\u0000-\u024F\s\u2000-\u2BFF\uD800-\uDFFF]/.test(t)) return true; // any other script
    if (RU_WORDS.test(t) || ENG.test(t)) return false;
    if (ENG_DOMAIN.test(t) && t.split(" ").length <= 2) return false;   // short product words like "price" or "naval oil"
    return FOREIGN_LATIN.test(t);                                 // Latin text: only when it clearly is another language
  }
  var SCRIPTS = [[/[\u0400-\u04FF]/, "ru"], [/[\u0370-\u03FF]/, "el"], [/[\u0590-\u05FF]/, "he"], [/[\u0600-\u06FF]/, "ar"], [/[\u3040-\u30FF]/, "ja"], [/[\uAC00-\uD7AF]/, "ko"], [/[\u0E00-\u0E7F]/, "th"], [/[\u0900-\u097F]/, "hi"], [/[\u0980-\u09FF]/, "bn"]];
  var RTL = { ar: 1, fa: 1, he: 1, ur: 1, ps: 1, ku: 1, sd: 1 };
  function guessScript(raw) { for (var i = 0; i < SCRIPTS.length; i++) if (SCRIPTS[i][0].test(raw)) return SCRIPTS[i][1]; return ""; }
  var cache = {};
  function mt(q, from, to) {
    q = String(q).slice(0, 450); var k = from + "|" + to + "|" + q;
    if (cache[k]) return Promise.resolve(cache[k]);
    return fetch("https://api.mymemory.translated.net/get?q=" + encodeURIComponent(q) + "&langpair=" + encodeURIComponent(from + "|" + to))
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var d = j && j.responseData;
        if (!d || !d.translatedText || (j.responseStatus && Number(j.responseStatus) !== 200) || /MYMEMORY WARNING|QUERY LENGTH/i.test(d.translatedText)) throw new Error("mt");
        var o = { text: String(d.translatedText), src: String(d.detectedLanguage || "").toLowerCase().split(/[-_]/)[0] };
        cache[k] = o; return o;
      });
  }
  function mtLines(text, to) { // keeps product list lines ("• name: PKR ..") as they are
    return Promise.all(String(text).split("\n").map(function (ln) {
      if (!ln.trim() || /^\s*[•—]/.test(ln)) return Promise.resolve(ln);
      return mt(ln, "en", to).then(function (o) { return o.text; }).catch(function () { return ln; });
    })).then(function (a) { return a.join("\n"); });
  }

  var LOCAL = {
    it: { view: "Visualizza", add: "Aggiungi al carrello", out: "Esaurito", wa: "Chatta su WhatsApp", title: "Chatta con noi", ph: "Scrivi la tua domanda…", send: "Invia", trackBtn: "Traccia il tuo ordine", chips: ["Pelle che prude", "Prezzi", "Spedizione", "Traccia il tuo ordine"] },
    es: { view: "Ver", add: "Añadir al carrito", out: "Agotado", wa: "Chatear por WhatsApp", title: "Chatea con nosotros", ph: "Escribe tu pregunta…", send: "Enviar", trackBtn: "Rastrear mi pedido", chips: ["Piel con picazón", "Precios", "Envío", "Rastrear mi pedido"] },
    fr: { view: "Voir", add: "Ajouter au panier", out: "Épuisé", wa: "Discuter sur WhatsApp", title: "Discutez avec nous", ph: "Écrivez votre question…", send: "Envoyer", trackBtn: "Suivre ma commande", chips: ["Peau qui démange", "Prix", "Livraison", "Suivre ma commande"] },
    de: { view: "Ansehen", add: "In den Warenkorb", out: "Ausverkauft", wa: "Per WhatsApp chatten", title: "Chatten Sie mit uns", ph: "Stellen Sie Ihre Frage…", send: "Senden", trackBtn: "Bestellung verfolgen", chips: ["Juckende Haut", "Preise", "Lieferung", "Bestellung verfolgen"] },
    pt: { view: "Ver", add: "Adicionar ao carrinho", out: "Esgotado", wa: "Conversar no WhatsApp", title: "Fale conosco", ph: "Escreva sua pergunta…", send: "Enviar", trackBtn: "Rastrear pedido", chips: ["Pele com coceira", "Preços", "Entrega", "Rastrear pedido"] },
    tr: { view: "Görüntüle", add: "Sepete ekle", out: "Tükendi", wa: "WhatsApp'ta yazın", title: "Bizimle sohbet edin", ph: "Sorunuzu yazın…", send: "Gönder", trackBtn: "Siparişimi takip et", chips: ["Kaşıntılı cilt", "Fiyatlar", "Teslimat", "Siparişimi takip et"] },
    ru: { view: "Смотреть", add: "В корзину", out: "Нет в наличии", wa: "Написать в WhatsApp", title: "Напишите нам", ph: "Введите ваш вопрос…", send: "Отправить", trackBtn: "Отследить заказ", chips: ["Зуд кожи", "Цены", "Доставка", "Отследить заказ"] },
    ar: { view: "عرض", add: "أضف إلى السلة", out: "نفد المخزون", wa: "تواصل عبر واتساب", title: "تحدث معنا", ph: "اكتب سؤالك…", send: "إرسال", trackBtn: "تتبع الطلب", chips: ["حكة في الجلد", "الأسعار", "التوصيل", "تتبع الطلب"] },
    fa: { view: "مشاهده", add: "افزودن به سبد", out: "ناموجود", wa: "گفتگو در واتس‌اپ", title: "با ما گفتگو کنید", ph: "سؤال خود را بنویسید…", send: "ارسال", trackBtn: "پیگیری سفارش", chips: ["خارش پوست", "قیمت‌ها", "ارسال", "پیگیری سفارش"] },
    hi: { view: "देखें", add: "कार्ट में जोड़ें", out: "स्टॉक में नहीं", wa: "WhatsApp पर चैट करें", title: "हमसे बात करें", ph: "अपना सवाल लिखें…", send: "भेजें", trackBtn: "ऑर्डर ट्रैक करें", chips: ["त्वचा में खुजली", "कीमतें", "डिलीवरी", "ऑर्डर ट्रैक करें"] }
  };
  var CHIPEN = ["I have itchy skin", "What are your prices?", "Delivery", "Track my order"];
  var labelCache = {};
  function labelsFor(code) {
    if (LOCAL[code]) return Promise.resolve(LOCAL[code]);
    if (labelCache[code]) return Promise.resolve(labelCache[code]);
    var keys = ["view", "add", "out", "wa", "title", "ph", "send"], src = L.en, res = { chips: [], trackBtn: L.en.trackBtn }, ok = function (o, orig) { return o.text && !/[\[\]]/.test(o.text) && o.text.length <= orig.length * 4 + 12; };
    var jobs = keys.map(function (k) { return mt(src[k], "en", code).then(function (o) { res[k] = ok(o, src[k]) ? o.text : src[k]; }).catch(function () { res[k] = src[k]; }); });
    src.chips.forEach(function (c, i) { jobs.push(mt(c, "en", code).then(function (o) { res.chips[i] = ok(o, c) ? o.text : c; }).catch(function () { res.chips[i] = c; })); });
    return Promise.all(jobs).then(function () { labelCache[code] = res; return res; });
  }
  function viaEnglish(enText, src, products) {
    var r = reply(enText, products, "en");
    if (!src) return Promise.resolve(r);                    // language unknown: English answer
    return Promise.all([mtLines(r.text, src), labelsFor(src)]).then(function (x) {
      return { lang: "x", code: src, text: x[0], ids: r.ids, link: r.link ? { href: r.link.href, label: x[1].trackBtn || L.en.trackBtn } : null, labels: x[1], rtl: !!RTL[src] };
    });
  }
  // replyAny(text, products) -> Promise of the same shape as reply(), plus {code, labels, rtl} for other languages
  function replyAny(raw, products) {
    if (!needsMT(raw)) return Promise.resolve(reply(raw, products));
    return mt(raw, "Autodetect", "en").then(function (a) {
      var src = a.src || guessScript(raw);
      if (!/^(it|es|fr|de|pt|tr|ru|uk|ar|fa|he|hi|bn|el|ja|ko|th|vi|id|ms|nl|pl|ro|cs|sv|da|no|fi|hu|bg|sr|hr|sk|sl|ta|te|ur_|ps)$/.test(src)) return reply(raw, products);
      return viaEnglish(a.text, src, products);
    }).catch(function () { var r = reply(raw, products); if (r.lang === "other" || needsMT(raw)) r.text = L.en.other; return r; });
  }

  // ---------- intents ----------
  var R = {
    doctor: /bleed|blood|infect|\bpus\b|fever|\bpain|swell|\bbaby|child|infant|toddler|khoon|bukhar|dard|bacha|bachay|bachon|sojan|خون|بخار|درد|بچہ|بچے|بچوں|انفیکشن|سوجن|پیپ|出血|流血|血|感染|发烧|发热|疼|痛|肿|脓|婴儿|宝宝|孩子|儿童|小孩/,
    howru: /(^|\s)(kc|kese|kesi|kesa|kaise|kaisay|kaisi|kaisa)\s+(aap\s+|ap\s+|tum\s+)?(ho|hu|hun|hn|hoon|hain)(\s|$)|how are you|how r u|how do you do|how.s it going|kaise ho|kaisay ho|kese ho|kaisi ho|aap kaise|ap kaise|kya haal|kia haal|haal chal|کیسے ہو|کیسی ہو|کیسے ہیں|کیا حال|آپ کیسے|你好吗|最近怎么样|过得怎么样/,
    who: /who are you|what are you|are you a bot|are you real|aap kaun|ap kaun|tum kaun|kaun ho|آپ کون|تم کون|کون ہو|你是谁|你是机器人/,
    bye: /^(bye|goodbye|see you|take care|allah hafiz|khuda hafiz|khudahafiz|alvida|اللہ حافظ|خدا حافظ|الوداع|再见|拜拜)/,
    okay: /^(ok|okay|k|theek hai|theek|thik hai|acha|accha|achha|haan|han|ji|ji haan|yes|sure|fine|great|nice|good|ٹھیک ہے|ٹھیک|اچھا|ہاں|جی|好的|好|行|嗯)$/,
    hello: /^(hi|hii|hello|hey|salam|salaam|assalam|assalamualaikum|aoa|السلام|سلام|ہیلو|ہائے|你好|您好|哈喽|嗨|早上好|晚上好)/,
    thanks: /thank|shukriya|shukria|jazak|شکریہ|مہربانی|谢谢|感谢|多谢/,
    track: /track|order status|where is my order|my order|order kahan|parcel|ٹریک|آرڈر کہاں|پارسل|追踪|跟踪|订单状态|我的订单|查询订单|查订单|包裹|物流/,
    delivery: /deliver|shipping|courier|\bship\b|kab tak|kitne din|ڈیلیوری|شپنگ|کورئیر|کتنے دن|配送|送货|快递|发货|运费|多久|几天/,
    payment: /\bpay|\bcod\b|cash|easypaisa|jazzcash|\bcard\b|paisay|ادائیگی|پیسے|کیش|ایزی پیسہ|جاز کیش|付款|支付|付钱|货到付款|现金/,
    contact: /contact|whatsapp|\bcall\b|phone|helpline|رابطہ|واٹس|فون|联系|微信|电话|客服/,
    price: /price|cost|\brate\b|how much|qeemat|keemat|kitna|kitni|kitne|قیمت|کتنا|کتنی|کتنے|ریٹ|价格|价钱|售价|多少钱|多少/,
    ingr: /ingredient|made of|contain|ajza|ajzaa|اجزا|成分|配料|原料/,
    howto: /how (to|do i) use|how to apply|\bapply|usage|directions|istemal|istamal|lagana|lagao|lagaun|lagani|kaise use|استعمال|لگانا|لگاؤ|لگاوں|طریقہ|怎么用|怎么使用|如何使用|使用方法|用法|怎么涂|如何涂|怎么敷/,
    prec: /precaution|side effect|\bsafe|allerg|ehtiyat|ehtiyaat|nuksan|احتیاط|نقصان|الرجی|注意|副作用|安全|过敏|禁忌/,
    stock: /\bstock|available|availability|dastiyab|mojood|maujood|دستیاب|موجود|اسٹاک|有货|库存|现货|缺货/
  };
  var NEED = [
    { re: /itch|kharish|khujli|kharash|خارش|کھجلی|痒|瘙痒/, ids: ["soaking-solution", "psoriolio"] },
    { re: /scalp|hair|baal|dandruff|بال|سر\b|头皮|头发|头屑|脱发/, ids: ["psoriolio"] },
    { re: /dry|dryness|rough|khushk|khushki|خشک|خشکی|干燥|干性|粗糙|皮肤干/, ids: ["psoriolio", "naval-oil", "soaking-solution"] },
    { re: /bath|soak|\btub\b|nahana|nahane|nahan|نہا|باتھ|غسل|洗澡|泡澡|沐浴|浸泡/, ids: ["soaking-solution"] },
    { re: /face|acne|oily|pimple|chehra|chehre|daane|\bdane\b|mud|mask|multani|چہر|دانے|ملتانی|مٹی|ماسک|脸|面部|痘|粉刺|面膜|泥/, ids: ["fullers-earth"] },
    { re: /navel|naval|naaf|nabhi|ناف|肚脐/, ids: ["naval-oil"] },
    { re: /油/, ids: ["naval-oil", "psoriolio"] },
    { re: /body|\bskin\b|jild|جلد|بدن|身体|皮肤|全身/, ids: ["psoriolio", "soaking-solution"] }
  ];
  var BYNAME = {
    "naval-oil": /naval|navel|naaf|nabhi|ناف|肚脐/,
    "psoriolio": /psoriolio|hair.{0,8}body|body.{0,8}oil|پسوریولیو|身体油|头发和身体/,
    "fullers-earth": /fuller|multani|mud mask|mitti|فلر|ملتانی|مٹی|富勒|泥面膜|面膜|白泥/,
    "soaking-solution": /soaking|anti.?itching|bath solution|نہانے کا|سوکنگ|抗痒|止痒浸泡|浸泡液|泡澡|泡浴/
  };
  var STOP = /^(the|and|for|with|you|your|are|have|what|which|any|can|please|about|from|that|this|need|want|product|products|show|tell|give|best|good|hai|hain|aur|mujhe|chahiye|kya)$/;

  function fill(s, o) { return String(s).replace(/\{(\w+)\}/g, function (_, k) { return o[k] == null ? "" : o[k]; }); }
  function pk(n) { return "PKR " + Number(n).toLocaleString("en-PK", { maximumFractionDigits: 2 }); }

  // reply(text, products) -> { lang, text, ids, link }
  function reply(raw, products, forceLang) {
    var list = Array.isArray(products) ? products : [];
    var byId = {}; list.forEach(function (p) { byId[p.id] = p; });
    var t = norm(raw), lang = forceLang || detect(t), S = L[lang === "other" ? "en" : lang];
    var out = function (txt, ids, link) { return { lang: lang, text: txt, ids: ids || [], link: link || null }; };
    if (!t) return out(S.hello);
    if (lang === "other") return out(L.en.other);
    if (R.doctor.test(t)) return out(S.doctor);
    if (R.howru.test(t)) return out(S.howru);
    if (R.who.test(t)) return out(S.who);
    if (R.bye.test(t)) return out(S.bye);
    if (R.okay.test(t)) return out(S.okay);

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

    if (R.track.test(t)) return out(S.track, [], { href: "/#track", label: S.trackBtn });
    if (R.delivery.test(t)) return out(S.delivery);
    if (R.payment.test(t)) return out(S.payment);

    // need-based suggestions
    var ids = [];
    NEED.forEach(function (n) { if (n.re.test(t)) n.ids.forEach(function (id) { if (byId[id] && ids.indexOf(id) < 0) ids.push(id); }); });
    var m = t.match(/(?:under|below|less than|within|upto|up to|kam|se kam|tak|سے کم|低于|不超过|少于|小于|不到)\D{0,6}(\d{3,6})/) || t.match(/(\d{3,6})\s*(?:se kam|tak|or less|سے کم|以下|以内)/);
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

  if (typeof document === "undefined") { if (typeof module !== "undefined") module.exports = { reply: reply, replyAny: replyAny, viaEnglish: viaEnglish, L: L, needsMT: needsMT }; return; }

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
    "#pcChat form button{background:#c9a43a;color:#111;border:0;border-radius:8px;padding:0 14px;font-weight:600;cursor:pointer}#pcChat .cw{display:block;text-align:center;padding:8px;border-top:1px solid #2b2b2b;color:#e0bf55;text-decoration:none;font-size:13px}" +
    "#pcChat form button#pcMic,#pcChat form button#pcVL{background:none;border:1px solid #c9a43a;color:#e0bf55;padding:0 10px;font-size:15px}#pcChat form button#pcVL{font-size:12px}#pcChat form button.on{background:#c9a43a;color:#111}" +
    "#pcChat .spk{display:flex;gap:8px;align-items:center;padding:6px 12px;border-top:1px solid #2b2b2b;font-size:13px;color:#e0bf55;cursor:pointer}#pcChat .spk input{width:18px;height:18px;accent-color:#c9a43a}#pcChat .cc{flex:none}#pcChat .note{font-size:10.5px;line-height:1.35;padding:4px 12px}html.a11y-read #pcChat,html.a11y-read #pcChat *{letter-spacing:.02em;word-spacing:.05em}" +
    "@media(max-width:600px){#pcChat{left:8px;right:8px;width:auto;bottom:calc(8px + env(safe-area-inset-bottom,0px));height:calc(100vh - 80px);height:calc(100dvh - 80px);max-height:680px;font-size:15px}" +
    "#pcChat .cc{flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch;padding-bottom:6px}#pcChat .cc button{white-space:nowrap;flex:none}#pcChat .b{max-width:92%}#pcChat input{font-size:16px}#pcChat .aix{padding:4px 10px}}";
  document.head.appendChild(css);

  var box = document.createElement("div"); box.id = "pcChat"; box.hidden = true; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Chat");
  box.innerHTML = '<div class="ch"><span id="pcT">' + L.en.title + '</span><button type="button" id="pcX" aria-label="Close">×</button></div><div class="cm" id="pcM" aria-live="polite"></div><div class="cc" id="pcC"></div>' +
    '<label class="spk" id="pcSpL" hidden><input type="checkbox" id="pcSp"> \uD83D\uDD0A Read answers aloud</label><form id="pcF"><input id="pcI" autocomplete="off" maxlength="500" placeholder="' + L.en.ph + '" aria-label="Your message"><button type="button" id="pcVL" aria-label="Voice language" hidden></button><button type="button" id="pcMic" aria-label="Speak your question" hidden>\uD83C\uDFA4</button><button type="submit">' + L.en.send + '</button></form><a class="cw" id="pcW" target="_blank" rel="noopener">' + L.en.wa + '</a>';
  document.body.appendChild(box);
  var M = box.querySelector("#pcM"), I = box.querySelector("#pcI"), C = box.querySelector("#pcC");
  box.querySelector("#pcW").href = waLink();

  function say(txt, who, rtl) { var d = document.createElement("div"); d.className = "b " + who + (rtl && who === "bot" ? " rtl" : ""); d.textContent = txt; M.appendChild(d); M.scrollTop = M.scrollHeight; return d; }
  var CHIPQ = { en: ["I have itchy skin", "What are your prices?", "Delivery", "Track my order"], ur: ["مجھے خارش ہے", "قیمتیں کیا ہیں؟", "ڈیلیوری", "آرڈر ٹریک"], ru: ["Mujhe kharish hai", "Qeemat kya hai?", "Delivery", "Order track"], zh: ["我皮肤痒", "价格是多少？", "配送", "查询订单"] };
  function lab(r) { if (r.labels) return { S: r.labels, q: null, code: r.code, rtl: r.rtl }; var k = L[r.lang] ? r.lang : "en"; return { S: L[k], q: CHIPQ[k], rtl: k === "ur" }; }
  function card(p, S) {
    var off = p.stock === 0, d = document.createElement("div"); d.className = "pc";
    d.innerHTML = '<img src="' + E(p.image) + '" alt=""><div class="i"><strong>' + E(p.name) + '</strong><span>' + E(pk(p.price)) + '</span><div class="a"><a href="/product/' + E(p.id) + '">' + E(S.view) + '</a><button type="button" data-add="' + E(p.id) + '"' + (off ? " disabled" : "") + '>' + E(off ? S.out : S.add) + '</button></div></div>';
    M.appendChild(d);
  }
  function chips(S, q, code) {
    C.innerHTML = ""; S.chips.forEach(function (c, i) { var b = document.createElement("button"); b.type = "button"; b.textContent = c; b.onclick = function () { if (window.PCAI && PCAI.on()) ask(c); else if (code) show(c, viaEnglish(CHIPEN[i], code, products())); else ask(q[i]); }; C.appendChild(b); });
  }
  function ui(S, rtl) { box.querySelector("#pcT").textContent = S.title; I.placeholder = S.ph; box.querySelector("form button").textContent = S.send; box.querySelector("#pcW").textContent = S.wa; box.dir = rtl ? "rtl" : "ltr"; }
  var busy = false;
  function show(txt, promise, wait) {
    if (busy) return; busy = true; say(txt, "me"); I.value = "";
    if (wait) wait = say("…", "bot");
    promise.then(function (r) {
      if (wait) wait.remove();
      var x = lab(r); ui(x.S, x.rtl);
      say(r.text, "bot", x.rtl);
      var byId = {}; products().forEach(function (p) { byId[p.id] = p; });
      r.ids.forEach(function (id) { if (byId[id]) card(byId[id], x.S); });
      if (r.link) { var a = document.createElement("a"); a.className = "lk"; a.href = r.link.href; a.textContent = r.link.label; M.appendChild(a); }
      chips(x.S, x.q, x.code); M.scrollTop = M.scrollHeight;
    }).then(function () { busy = false; }, function () { busy = false; });
  }
  function ask(txt, opts) {
    txt = String(txt || "").trim(); if (!txt || busy) return;
    if (window.PCAI && PCAI.on()) return PCAI.ask(txt, opts); // real AI assistant (needs the server key); otherwise the built-in answers below
    show(txt, replyAny(txt, products()), needsMT(txt));
  }
  function open(show) {
    box.hidden = !show;
    if (show) { if (!M.children.length) { say(L.en.hello, "bot"); chips(L.en, CHIPQ.en); } I.focus(); }
  }
  box.querySelector("#pcX").onclick = function () { open(false); };
  // voice typing: speak the question in Urdu, Hindi/Roman Urdu or English (Chrome and similar browsers). A question asked by voice is answered aloud too.
  var voiceNext = false, spOn = false, spBox = box.querySelector("#pcSp");
  if ("speechSynthesis" in window) { box.querySelector("#pcSpL").hidden = false; try { spOn = localStorage.getItem("pc_sp") === "1"; } catch (e) {} spBox.checked = spOn; spBox.onchange = function () { spOn = spBox.checked; try { localStorage.setItem("pc_sp", spOn ? "1" : "0"); } catch (e) {} if (spOn) speechSynthesis.getVoices(); else speechSynthesis.cancel(); }; }
  function pickVoice(lang) {
    var vs = (window.speechSynthesis && speechSynthesis.getVoices()) || [], l = lang.toLowerCase();
    var ex = vs.filter(function (v) { return v.lang.toLowerCase().replace("_", "-") === l; })[0];
    return ex || vs.filter(function (v) { return v.lang.toLowerCase().slice(0, 2) === l.slice(0, 2); })[0] || null;
  }
  function speak(text) {
    if (!("speechSynthesis" in window)) return;
    var parts = String(text).replace(/\s+/g, " ").trim().slice(0, 700).split(/(?<=[.!?\u06D4\u061F])\s+/).filter(Boolean), missing = false;
    if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
    window.__pcU = [];
    parts.forEach(function (t) {
      var ar = (t.match(/[\u0600-\u06FF]/g) || []).length, dv = (t.match(/[\u0900-\u097F]/g) || []).length, la = (t.match(/[A-Za-z]/g) || []).length;
      if (!ar && !dv && !la) return;
      var lang = ar >= dv && ar >= la ? "ur-PK" : dv >= la ? "hi-IN" : "en-IN", v = pickVoice(lang);
      if (!v && speechSynthesis.getVoices().length && lang !== "en-IN") { missing = true; return; }
      var u = new SpeechSynthesisUtterance(t); u.lang = lang; if (v) u.voice = v; window.__pcU.push(u); speechSynthesis.speak(u);
    });
    if (missing) say("Your device has no voice for this language, so I can only show the answer in writing. English and Roman Urdu answers can be read aloud.", "bot");
  }
  new MutationObserver(function (ms) {
    if (!voiceNext && !spOn) return;
    ms.forEach(function (m) { m.addedNodes.forEach(function (n) {
      if (!(voiceNext || spOn) || !n.classList || !n.classList.contains("b") || n.classList.contains("me")) return;
      var c = n.cloneNode(true), w = c.querySelector(".who"); if (w) w.remove();
      var t = c.textContent.trim(); if (!t || t === "…" || t === "..." || t === L.en.hello) return;
      voiceNext = false; speak(t);
    }); });
  }).observe(M, { childList: true });
  function askVoice(t, code) { voiceNext = true; ask(t, { voice: String(code || "en").slice(0, 2) }); setTimeout(function () { voiceNext = false; }, 150000); }
  (function () {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition, mic = box.querySelector("#pcMic"), vl = box.querySelector("#pcVL");
    if (!SR) return;
    var LANGS = [["ur-PK", "\u0627\u0631\u062F\u0648"], ["hi-IN", "\u0939\u093F\u0902/RU"], ["en-IN", "EN"]], cur = 0, rec = null, ph0 = "";
    try { var sv = localStorage.getItem("pc_vl"); LANGS.forEach(function (l, i) { if (l[0] === sv) cur = i; }); } catch (e) {}
    mic.hidden = vl.hidden = false; vl.textContent = LANGS[cur][1];
    vl.onclick = function () { cur = (cur + 1) % LANGS.length; vl.textContent = LANGS[cur][1]; try { localStorage.setItem("pc_vl", LANGS[cur][0]); } catch (e) {} };
    mic.onclick = function () {
      if (rec) { rec.stop(); return; }
      if (window.speechSynthesis) { speechSynthesis.getVoices(); try { speechSynthesis.speak(new SpeechSynthesisUtterance("")); } catch (e) {} }
      ph0 = I.placeholder; rec = new SR(); rec.lang = LANGS[cur][0]; rec.interimResults = false; rec.maxAlternatives = 1; mic.classList.add("on"); I.placeholder = "\uD83C\uDFA4 Listening\u2026";
      rec.onresult = function (ev) { var t = ev.results[0][0].transcript; I.value = t; askVoice(t, LANGS[cur][0]); };
      rec.onerror = function (ev) { say(ev.error === "not-allowed" || ev.error === "service-not-allowed" ? "The microphone is blocked. Tap the lock icon next to the web address, open Permissions, and allow Microphone. If this page is open inside WhatsApp or another app, open it in Chrome instead. You can also tap the microphone key on your phone keyboard and speak." : "I could not hear you. Please try again.", "bot"); };
      rec.onend = function () { rec = null; mic.classList.remove("on"); I.placeholder = ph0; };
      try { rec.start(); } catch (e) { rec = null; mic.classList.remove("on"); I.placeholder = ph0; }
    };
  })();
  box.querySelector("#pcF").onsubmit = function (e) { e.preventDefault(); ask(I.value); };
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !box.hidden) open(false); });

  // hooks for the AI layer (ai-chat-ui.js)
  window.PCChat = { box: box, M: M, I: I, C: C, products: products, say: say, card: function (p) { card(p, L.en); }, fallback: function (t) { return replyAny(t, products()); }, open: open, ask: ask, askVoice: askVoice,
    busy: function (v) { if (v !== undefined) busy = v; return busy; }, hello: function () { return L.en.hello; } };
  document.head.appendChild(Object.assign(document.createElement("script"), { src: "/ai-chat-ui.js" }));

  var btn = document.getElementById("aiBtn");
  if (btn) { btn.textContent = "Ask us"; btn.setAttribute("aria-label", "Ask us (chat)"); btn.onclick = function (e) { if (e && e.preventDefault) e.preventDefault(); var old = document.getElementById("aiPanel"); if (old) old.hidden = true; open(box.hidden); }; }
})();
