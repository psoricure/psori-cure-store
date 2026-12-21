// AI layer for the website chat window. Loaded by chatbot.js. If the AI is not set up on the server, nothing changes and the
// built-in answers keep working. Every message is labelled: "AI assistant" or "PSORI CURE team". The AI key never reaches this file.
(function () {
  var C = window.PCChat; if (!C || window.PCAI) return;
  var on = false, mode = "ai", chat = null, history = [], lastId = 0, timer = null, E = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var SS = { get: function (k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } }, set: function (k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  var keep = SS.get("pc_ai_keep") === true;

  var css = document.createElement("style");
  css.textContent = "#pcChat [hidden]{display:none!important}#pcChat .who{display:block;font-size:10px;letter-spacing:.06em;text-transform:uppercase;opacity:.7;margin-bottom:3px}" +
    "#pcChat .b.team{background:#1d2a1d;border:1px solid #4d8a4d;align-self:flex-start}#pcChat .b.ai{background:#1a1a1a;align-self:flex-start}" +
    "#pcChat .note{font-size:11px;color:#a89a74;padding:6px 12px;border-bottom:1px solid #2b2b2b}" +
    "#pcChat .aix{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:6px 12px;border-top:1px solid #2b2b2b;font-size:12px}" +
    "#pcChat .aix label{display:flex;gap:6px;align-items:center;cursor:pointer}#pcChat .aix button{background:none;border:1px solid #c9a43a;color:#e0bf55;border-radius:99px;padding:5px 10px;font-size:12px;cursor:pointer}" +
    "#pcChat .hf{display:grid;gap:6px;background:#141414;border:1px solid #c9a43a;border-radius:10px;padding:10px;align-self:stretch;font-size:13px}" +
    "#pcChat .hf input[type=text],#pcChat .hf input[type=tel],#pcChat .hf input[type=email]{background:#0c0c0c;border:1px solid #333;border-radius:6px;padding:7px;color:#f2ead8;width:100%;box-sizing:border-box}" +
    "#pcChat .hf label{display:flex;gap:6px;align-items:flex-start;font-size:12px}#pcChat .hf .err{color:#e57373;min-height:1em;font-size:12px}" +
    "#pcChat input[type=checkbox]{flex:none;width:16px;height:16px;min-width:16px;padding:0;margin:2px 0 0;accent-color:#c9a43a}#pcChat .hf button{background:#c9a43a;color:#111;border:0;border-radius:7px;padding:8px;font-weight:600;cursor:pointer}";
  document.head.appendChild(css);

  var note = document.createElement("div"); note.className = "note"; note.hidden = true;
  note.textContent = "AI assistant. Answers come from our product information. It cannot give medical advice. For skin conditions or medicines, ask a doctor.";
  C.box.querySelector(".ch").insertAdjacentElement("afterend", note);
  var bar = document.createElement("div"); bar.className = "aix"; bar.hidden = true;
  bar.innerHTML = '<label><input type="checkbox" id="aiKeep"> Save this chat</label><button type="button" id="aiHuman">Talk to a person</button>';
  C.box.querySelector("form").insertAdjacentElement("beforebegin", bar);
  bar.querySelector("#aiKeep").checked = keep;
  bar.querySelector("#aiKeep").onchange = function () { keep = this.checked; SS.set("pc_ai_keep", keep); };
  bar.querySelector("#aiHuman").onclick = function () { handoverForm(); };
  var nc = document.createElement("button"); nc.type = "button"; nc.textContent = "New AI chat"; nc.hidden = true; bar.appendChild(nc);
  nc.onclick = function () { chat = null; mode = "ai"; history = []; lastId = 0; clearInterval(timer); timer = null; save(); nc.hidden = true; bubble("New chat started. Ask me anything about our products.", "ai", "AI assistant"); };

  function bubble(txt, kind, label) { var d = document.createElement("div"); d.className = "b " + kind; var w = document.createElement("span"); w.className = "who"; w.textContent = label; var t = document.createElement("span"); t.textContent = txt; d.appendChild(w); d.appendChild(t); C.M.appendChild(d); C.M.scrollTop = C.M.scrollHeight; return t; }
  var botLabel = function () { return mode === "ai" ? "AI assistant" : "PSORI CURE team"; };
  function me(txt) { C.say(txt, "me"); C.I.value = ""; }
  function cards(ids) { var by = {}; C.products().forEach(function (p) { by[p.id] = p; }); (ids || []).forEach(function (id) { if (by[id]) C.card(by[id]); }); }
  function save() { SS.set("pc_ai", chat ? { id: chat.id, token: chat.token, mode: mode, lastId: lastId } : null); }

  function ask(txt, opts) {
    if (C.busy()) return; C.busy(true); me(txt);
    var wait = bubble("…", mode === "ai" ? "ai" : "team", botLabel());
    var body = { action: "ask", message: txt, history: history.slice(-10), keep_history: keep && !chat };
    if (opts && opts.voice) body.voice = opts.voice;
    if (chat) { body.chat_id = chat.id; body.chat_token = chat.token; }
    window.api("ai-chat", body).then(function (r) {
      if (r.chat_id && r.chat_token) { chat = { id: r.chat_id, token: r.chat_token }; save(); }
      if (r.fallback && !r.reply) { // AI not available: the built-in answer, clearly labelled
        var f = C.fallback(txt); return f.then(function (x) { wait.parentNode.remove(); bubble(x.text, "ai", "Automatic answer"); cards(x.ids); done(txt, x.text); });
      }
      if (r.reply === null) { wait.parentNode.remove(); if (r.status) { mode = "human"; startPoll(); } bubble("Your message was sent to our team. They will reply here. To ask the AI assistant instead, press \"New AI chat\".", "team", "PSORI CURE team"); nc.hidden = false; return; }
      wait.parentNode.remove(); bubble(r.reply, "ai", "AI assistant"); cards(r.product_ids);
      if (r.offer_handover) handoverForm();
      done(txt, r.reply);
    }).catch(function (e) {
      wait.parentNode.remove(); bubble(e.message || "Something went wrong. Please try again.", "ai", "AI assistant");
    }).then(function () { C.busy(false); });
  }
  function done(q, a) { history.push({ role: "user", text: q }, { role: "model", text: a }); history = history.slice(-12); }

  function handoverForm() {
    if (C.M.querySelector(".hf")) return;
    var f = document.createElement("form"); f.className = "hf";
    f.innerHTML = '<strong>Talk to our team</strong><input type="text" name="name" placeholder="Your name" maxlength="100" required><input type="tel" name="phone" placeholder="Phone number" maxlength="20"><input type="email" name="email" placeholder="Or email" maxlength="120">' +
      '<input type="text" name="note" placeholder="What do you need help with? (optional)" maxlength="300"><label><input type="checkbox" name="share"> I agree to share this chat with the PSORI CURE team so they can reply.</label><div class="err" role="alert"></div><button type="submit">Send to our team</button>';
    f.onsubmit = function (e) {
      e.preventDefault(); var v = function (k) { return f.elements[k].value.trim(); }, err = f.querySelector(".err"), btn = f.querySelector("button");
      if (!f.elements.share.checked) { err.textContent = "Please tick the box to share this chat with our team."; return; }
      btn.disabled = true; err.textContent = "";
      var b = { action: "handover", share: true, name: v("name"), phone: v("phone"), email: v("email"), note: v("note"), history: history };
      if (chat) { b.chat_id = chat.id; b.chat_token = chat.token; }
      window.api("ai-chat", b).then(function (r) {
        chat = { id: r.chat_id, token: r.chat_token || (chat && chat.token) }; mode = "human"; nc.hidden = false; f.remove(); bubble(r.message + " Reference: " + r.reference + ".", "team", "PSORI CURE team"); save(); startPoll();
      }).catch(function (x) { err.textContent = x.message; btn.disabled = false; });
    };
    C.M.appendChild(f); C.M.scrollTop = C.M.scrollHeight; f.elements.name.focus();
  }

  function startPoll() { if (timer || !chat) return; timer = setInterval(poll, 6000); poll(); }
  function poll() {
    if (!chat || C.box.hidden) return;
    window.api("ai-chat", { action: "poll", chat_id: chat.id, chat_token: chat.token, after: lastId }).then(function (r) {
      (r.messages || []).forEach(function (m) { lastId = Math.max(lastId, m.id); bubble(m.body, "team", "PSORI CURE team"); });
      if (r.status === "closed") { clearInterval(timer); timer = null; mode = "ai"; chat = null; save(); bubble("This chat was closed by our team. You can start a new question any time.", "team", "PSORI CURE team"); }
      else if (r.messages && r.messages.length) save();
    }).catch(function () {});
  }

  window.PCAI = { on: function () { return on; }, ask: ask };
  window.api("ai-chat").then(function (r) {
    on = !!(r && r.ai); note.hidden = bar.hidden = !on;
    var s = SS.get("pc_ai"); if (on && s && s.id) { chat = { id: s.id, token: s.token }; mode = s.mode || "ai"; lastId = s.lastId || 0; if (mode === "human") { nc.hidden = false; startPoll(); } }
  }).catch(function () { on = false; });

  // saved chats in the customer's account (Support tab)
  document.addEventListener("click", function (e) {
    var h = e.target.closest("[data-ai-hist]"), d = e.target.closest("[data-ai-forget]"); if (!h && !d) return;
    var out = document.getElementById("aiHist"); if (!out) return;
    if (h) window.api("ai-chat", { action: "mine" }).then(function (r) {
      out.innerHTML = r.chats.length ? r.chats.map(function (c) { return '<div class="fine"><strong>' + E(new Date(c.created_at).toLocaleDateString("en-GB")) + '</strong><br>' + c.messages.map(function (m) { return E(m.sender === "customer" ? "You" : m.sender === "human" ? "PSORI CURE team" : "AI assistant") + ": " + E(m.body); }).join("<br>") + "</div>"; }).join("") : '<p class="fine">You have no saved chats.</p>';
    }).catch(function (x) { out.textContent = x.message; });
    if (d && confirm("Delete all your saved chats? This cannot be undone.")) window.api("ai-chat", { action: "forget" }).then(function (r) { chat = null; save(); out.innerHTML = '<p class="fine">Deleted ' + r.deleted + " saved chat(s).</p>"; }).catch(function (x) { out.textContent = x.message; });
  });
})();
