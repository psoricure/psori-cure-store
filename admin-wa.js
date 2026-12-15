// Admin: WhatsApp settings, API status and customer message inbox. Secrets are never shown here; they live in Vercel.
(function () {
  const $ = (s, r) => (r || document).querySelector(s), A = () => window.PCAdmin, esc = (s) => A().esc(s);
  const box = $("#waDesk"); let data = null, inbox = null, thread = null;
  const STATE = { not_connected: ["off", "Not connected. Automatic WhatsApp messages are OFF. Click-to-chat buttons on the website still work."],
    untested: ["warn", "Credentials found but not tested yet. Automatic messages stay OFF until a test message is accepted by WhatsApp."],
    working: ["ok", "Working. A real test message was accepted by WhatsApp."] };

  async function load() { try { data = await A().api("admin-whatsapp"); inbox = await A().api("admin-whatsapp?view=inbox"); } catch (e) { box.innerHTML = '<p class="err">' + esc(e.message) + "</p>"; return; } draw(); }
  const tpl = (k, label) => { const c = data.config, t = c.templates[k] || {}, dis = A().isMgr() ? "" : " disabled";
    return `<div class="box"><label class="chk"><input type="checkbox" data-n="${k}" ${c.notify[k] ? "checked" : ""}${dis}> ${label}</label>
      <div class="grid2"><label>Approved template name<input type="text" data-t="${k}" value="${esc(t.name || "")}" placeholder="for example order_confirmation"${dis}></label>
      <label>Language code<input type="text" data-l="${k}" value="${esc(t.lang || "en")}"${dis}></label></div>
      <span class="muted">Template variables: ${esc(data.vars[k])}</span></div>`; };
  function draw() {
    const c = data.config, st = STATE[data.api_state], dis = A().isMgr() ? "" : " disabled", e = data.env, lt = c.last_test;
    box.innerHTML = `
    <div class="box"><h2>Connection status</h2>
      <div class="st ${st[0]}">${esc(st[1])}</div>
      <p class="muted">Server secrets (set in Vercel, never shown here): WA_ACCESS_TOKEN ${e.WA_ACCESS_TOKEN ? "✔ found" : "✘ missing"} · WA_PHONE_NUMBER_ID ${e.WA_PHONE_NUMBER_ID ? "✔ found" : "✘ missing"} · WA_VERIFY_TOKEN ${e.WA_VERIFY_TOKEN ? "✔ found" : "✘ missing"} · WA_APP_SECRET ${e.WA_APP_SECRET ? "✔ found" : "✘ missing"}</p>
      ${lt ? `<p class="muted">Last test: ${lt.ok ? "accepted" : "failed (" + esc(lt.error || "") + ")"} · ${esc(A().when(lt.at))}</p>` : ""}
      <div class="grid2"><label>Send test to (your WhatsApp number)<input type="tel" id="waTo" placeholder="+92 3xx xxxxxxx"${dis}></label>
      <label>Test template<input type="text" id="waTpl" value="hello_world"${dis}></label></div>
      <div><button class="btn small" id="waTest"${dis}>Send test message</button></div></div>
    <div class="box"><h2>Business number and support</h2>
      <label class="chk"><input type="checkbox" id="waOn" ${c.enabled ? "checked" : ""}${dis}> Show WhatsApp buttons on the website</label>
      <div class="grid2"><label>WhatsApp business number<input type="tel" id="waNum" value="+${esc(c.number)}"${dis}></label>
      <label>Fallback email (shown if WhatsApp is off)<input type="email" id="waMail" value="${esc(c.fallback_email || "")}"${dis}></label></div>
      <label>Greeting message<input type="text" id="waGreet" value="${esc(c.greeting)}"${dis}></label>
      <label class="chk"><input type="checkbox" id="waAi" ${c.ai_reply ? "checked" : ""}${dis}> Let the AI assistant answer customer WhatsApp messages (only works when the connection shows Working and the Gemini key is set). A message from our team always stops the AI for that customer.</label>
      <label>Support hours (optional)<input type="text" id="waHours" value="${esc(c.support_hours || "")}" placeholder="Mon to Sat, 10am to 7pm"${dis}></label></div>
    <div class="box"><h2>Automatic messages (WhatsApp Business API)</h2>
      <p class="muted">These only send when the connection above shows Working, the template is approved by Meta, and the customer agreed to WhatsApp updates in their account.</p>
      ${tpl("order_placed", "Order confirmation")}${tpl("shipped", "Shipping notification")}${tpl("delivered", "Delivery notification")}
      <p class="err" id="waErr" role="alert"></p><div><button class="btn" id="waSave"${dis}>Save settings</button></div></div>
    <div class="box"><h2>Webhook (for customer replies)</h2><p class="muted">In Meta, set Callback URL to <code>${esc(data.webhook_url)}</code> and use your WA_VERIFY_TOKEN as the verify token.</p></div>
    <div class="box"><h2>Customer messages</h2><div id="waInbox">${inboxHTML()}</div><div id="waThread"></div></div>`;
  }
  function inboxHTML() {
    if (inbox && inbox.note) return `<p class="muted">${esc(inbox.note)}</p>`;
    const l = (inbox && inbox.conversations) || [];
    return l.length ? l.map((c) => `<div class="msg"><button class="btn small ghost" data-open="${esc(c.wa_id)}">+${esc(c.wa_id)}</button> ${esc(c.last_body || "")} <span class="muted">${esc(A().when(c.last_at))}</span></div>`).join("")
      : '<p class="muted">No customer messages yet. Messages appear here once the API is connected and the webhook is set.</p>';
  }
  const val = (id) => $("#" + id).value.trim();
  box.addEventListener("click", async (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    try {
      if (b.id === "waSave") {
        const notify = {}, templates = {}; ["order_placed", "shipped", "delivered"].forEach((k) => { notify[k] = $(`[data-n=${k}]`).checked; templates[k] = { name: $(`[data-t=${k}]`).value.trim(), lang: $(`[data-l=${k}]`).value.trim() }; });
        $("#waErr").textContent = ""; b.disabled = true;
        try { await A().api("admin-whatsapp", { action: "save", enabled: $("#waOn").checked, number: val("waNum"), greeting: val("waGreet"), support_hours: val("waHours"), fallback_email: val("waMail"), ai_reply: $("#waAi").checked, notify, templates }); A().toast("WhatsApp settings saved."); await load(); }
        catch (x) { $("#waErr").textContent = x.message; } b.disabled = false;
      } else if (b.id === "waTest") {
        b.disabled = true; try { const r = await A().api("admin-whatsapp", { action: "test", to: val("waTo"), template: val("waTpl") }); A().toast(r.ok ? "WhatsApp accepted the test message." : "Test failed: " + r.error); } catch (x) { A().toast(x.message); } b.disabled = false; await load();
      } else if (b.dataset.open) {
        const t = await A().api("admin-whatsapp?view=thread&wa_id=" + encodeURIComponent(b.dataset.open)); thread = t.wa_id;
        $("#waThread").innerHTML = `<h2>+${esc(t.wa_id)}</h2>` + t.messages.map((m) => `<div class="msg ${m.direction}">${m.direction === "in" ? "Customer" : m.staff === "AI assistant" ? "AI assistant" : "Team"}: ${esc(m.body)} <span class="muted">${esc(A().when(m.created_at))}</span></div>`).join("")
          + `<label>Reply (allowed within 24 hours of their last message)<textarea id="waRep" rows="3" maxlength="1000"></textarea></label><div><button class="btn small" id="waSend">Send reply</button> <a class="btn small ghost" target="_blank" rel="noopener" href="https://wa.me/${esc(t.wa_id)}">Open in WhatsApp</a></div>`;
      } else if (b.id === "waSend") {
        b.disabled = true; try { await A().api("admin-whatsapp", { action: "reply", wa_id: thread, body: val("waRep") }); A().toast("Reply sent."); } catch (x) { A().toast(x.message); } b.disabled = false;
      }
    } catch (x) { A().toast(x.message); }
  });
  window.PCWa = { show(on, keepDesk) { box.hidden = !on; $("#desk").hidden = on || !!keepDesk; document.querySelectorAll("#tabs button").forEach((t) => t.classList.toggle("on", (t.dataset.tab === "wa") === on && !keepDesk)); if (on) load(); } };
  $("#tabs").addEventListener("click", (e) => { const t = e.target.closest("button"); if (!t) return; const n = t.dataset.tab; PCWa.show(n === "wa", n === "sup"); if (window.PCSup) PCSup.show(n === "sup"); document.querySelectorAll("#tabs button").forEach((x) => x.classList.toggle("on", x === t)); });
})();
