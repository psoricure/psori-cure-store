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
      <div class="box"><h2>Contact form messages</h2>${data.forms.length ? data.forms.map((f) => `<div class="msg"><strong>${esc(f.name || "")}</strong> ${esc(f.phone || f.email || "")} <span class="muted">${esc(A().when(f.created_at))}</span><br>${esc(f.subject || "")}: ${esc((f.body || "").slice(0, 300))}</div>`).join("") : '<p class="muted">No contact form messages.</p>'}</div>`;
  }
  async function openChat(id, keepText) {
    cur = id; let t; try { t = await A().api("admin-support?chat=" + encodeURIComponent(id)); } catch (e) { A().toast(e.message); return; }
    const c = t.chat, el = $("#supThread"); if (!el) return; const draft = keepText && $("#supRep") ? $("#supRep").value : "";
    el.innerHTML = `<h2>${esc(c.contact_name || "Visitor")}</h2><p class="muted">${esc(c.contact_phone || "")} ${esc(c.contact_email || "")} ${c.handover_note ? "· Note: " + esc(c.handover_note) : ""}</p>` +
      t.messages.map((m) => `<div class="msg ${m.sender === "human" ? "out" : ""}"><strong>${esc(who(m))}:</strong> ${esc(m.body)} <span class="muted">${esc(A().when(m.created_at))}</span></div>`).join("") +
      (c.status === "closed" ? '<div><button class="btn small ghost" data-act="reopen">Reopen chat</button></div>' :
        '<label>Reply to customer (shown in their chat as "PSORI CURE team")<textarea id="supRep" rows="3" maxlength="1000"></textarea></label><div><button class="btn small" data-act="reply">Send reply</button> <button class="btn small ghost" data-act="close">Close chat</button></div>');
    if ($("#supRep")) $("#supRep").value = draft;
  }
  box.addEventListener("click", async (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.dataset.chat) return openChat(b.dataset.chat);
    if (!b.dataset.act || !cur) return;
    try {
      b.disabled = true;
      await A().api("admin-support", { action: b.dataset.act, chat_id: cur, body: $("#supRep") ? $("#supRep").value.trim() : "" });
      A().toast(b.dataset.act === "reply" ? "Reply sent." : "Done."); await load();
    } catch (x) { A().toast(x.message); b.disabled = false; }
  });
  window.PCSup = { show(on) { box.hidden = !on; clearInterval(timer); if (on) { load(); timer = setInterval(() => { if (!box.hidden && !($("#supRep") && $("#supRep").value)) load(); }, 20000); } } };
})();
