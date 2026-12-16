// Admin: support inbox. Website chats (AI and human) and contact-form messages. Every message is labelled AI / Customer / Team.
(function () {
  const $ = (s, r) => (r || document).querySelector(s), A = () => window.PCAdmin, esc = (s) => A().esc(s);
  const box = $("#supDesk"); let data = null, cur = null, timer = null;
  const ST = { waiting_human: ["bad", "Waiting for a person"], human: ["g", "With our team"], ai: ["", "AI only"], closed: ["ok", "Closed"] };
  const who = (m) => m.sender === "customer" ? "Customer" : m.sender === "ai" ? "AI assistant" : m.sender === "human" ? "Team" + (m.staff ? " (" + m.staff + ")" : "") : "System";

  async function load() {
    try { data = await A().api("admin-support"); } catch (e) { box.innerHTML = '<p class="err">' + esc(e.message) + "</p>"; return; }
    draw(); if (cur) openChat(cur, true);
  }
  function draw() {
    const w = data.chats.filter((c) => c.status === "waiting_human").length;
    const tab = $('#tabs [data-tab=sup]'); if (tab) tab.textContent = "Support" + (w ? " (" + w + ")" : "");
    box.innerHTML = `<div class="box"><h2>Website chats</h2>${!data.tables_ready ? '<p class="muted">The chat tables are not set up yet. Run phase9-ai-support.sql in Supabase.</p>' : ""}
      ${data.chats.length ? data.chats.map((c) => `<div class="msg"><button class="btn small ghost" data-chat="${esc(c.id)}">${esc(c.name || "Visitor")}${c.registered ? " ·account" : ""}</button> <span class="tag ${ST[c.status][0]}">${ST[c.status][1]}</span> ${esc(c.phone || c.email || "")}<br><span class="muted">${esc(c.last_sender ? who({ sender: c.last_sender }) + ": " : "")}${esc((c.last_body || "").slice(0, 120))} · ${esc(A().when(c.updated_at))}</span></div>`).join("") : '<p class="muted">No chats yet. A chat appears here when a customer saves it or asks for a person.</p>'}
      <div id="supThread"></div></div>
      <div class="box"><h2>Customer feedback insights</h2><p class="muted">Ratings, themes and an AI summary of customer reviews.</p><div><button class="btn small ghost" data-insights>Analyse reviews</button></div><div id="supIns"></div></div>
      <div class="box"><h2>Contact form messages</h2>${data.forms.length ? data.forms.map((f) => `<div class="msg"><strong>${esc(f.name || "")}</strong> ${esc(f.phone || f.email || "")} <span class="muted">${esc(A().when(f.created_at))}</span><br>${esc(f.subject || "")}: ${esc((f.body || "").slice(0, 300))}</div>`).join("") : '<p class="muted">No contact form messages.</p>'}</div>`;
  }
  async function openChat(id, keepText) {
    cur = id; let t; try { t = await A().api("admin-support?chat=" + encodeURIComponent(id)); } catch (e) { A().toast(e.message); return; }
    const c = t.chat, el = $("#supThread"); if (!el) return; const draft = keepText && $("#supRep") ? $("#supRep").value : "";
    el.innerHTML = `<h2>${esc(c.contact_name || "Visitor")}</h2><p class="muted">${esc(c.contact_phone || "")} ${esc(c.contact_email || "")} ${c.handover_note ? "· Note: " + esc(c.handover_note) : ""}</p>` +
      t.messages.map((m) => `<div class="msg ${m.sender === "human" ? "out" : ""}"><strong>${esc(who(m))}:</strong> ${esc(m.body)} <span class="muted">${esc(A().when(m.created_at))}</span></div>`).join("") +
      '<div class="msg"><button class="btn small ghost" data-act="summary">Summarize this chat</button><div id="supSum" class="muted"></div></div>' +
      (c.status === "closed" ? '<div><button class="btn small ghost" data-act="reopen">Reopen chat</button></div>' :
        '<label>Reply to customer (shown in their chat as "PSORI CURE team")<textarea id="supRep" rows="3" maxlength="1000"></textarea></label><div><button class="btn small" data-act="reply">Send reply</button> <button class="btn small ghost" data-act="close">Close chat</button></div>');
    if ($("#supRep")) $("#supRep").value = draft;
  }
  async function insights(b) {
    b.disabled = true; const el = $("#supIns");
    try {
      const r = await A().api("admin-insights");
      if (r.tables_ready === false) { el.innerHTML = '<p class="muted">' + esc(r.message) + "</p>"; b.disabled = false; return; }
      el.innerHTML = `<p><strong>${r.total}</strong> reviews, average <strong>${r.average == null ? "n/a" : r.average}</strong> / 5. Ratings: ` + [5, 4, 3, 2, 1].map((n) => n + "★ " + r.distribution[n]).join(" · ") + "</p>" +
        (r.ai_summary ? '<p><strong>AI summary:</strong> ' + esc(r.ai_summary) + "</p>" : "") +
        (r.products.length ? "<p><strong>By product:</strong> " + r.products.map((p) => esc(p.name) + " " + p.average + " (" + p.reviews + ")").join(" · ") + "</p>" : "") +
        (r.themes.length ? "<p><strong>Themes:</strong> " + r.themes.map((t) => esc(t.theme) + ": " + t.mentions + " mention(s), " + t.positive + " positive, " + t.negative + " negative").join(" · ") + "</p>" : "") +
        (r.attention.length ? '<p><strong>Needs attention (low ratings):</strong></p>' + r.attention.map((x) => '<div class="msg">' + esc(x.product) + " " + x.rating + "★: " + esc(x.text) + "</div>").join("") : "");
    } catch (x) { A().toast(x.message); }
    b.disabled = false;
  }
  box.addEventListener("click", async (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.dataset.chat) return openChat(b.dataset.chat);
    if ("insights" in b.dataset) return insights(b);
    if (b.dataset.act === "summary" && cur) { try { b.disabled = true; const r = await A().api("admin-insights", { action: "summarize", chat_id: cur }); $("#supSum").innerHTML = "<strong>Summary" + (r.ai ? " (AI)" : "") + ":</strong> " + esc(r.summary); } catch (x) { A().toast(x.message); } b.disabled = false; return; }
    if (!b.dataset.act || !cur) return;
    try {
      b.disabled = true;
      await A().api("admin-support", { action: b.dataset.act, chat_id: cur, body: $("#supRep") ? $("#supRep").value.trim() : "" });
      A().toast(b.dataset.act === "reply" ? "Reply sent." : "Done."); await load();
    } catch (x) { A().toast(x.message); b.disabled = false; }
  });
  window.PCSup = { show(on) { box.hidden = !on; clearInterval(timer); if (on) { load(); timer = setInterval(() => { if (!box.hidden && !($("#supRep") && $("#supRep").value)) load(); }, 20000); } } };
})();
