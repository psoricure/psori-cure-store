// PSORI CURE orders desk (staff only). Talks to /api/admin-orders; the server checks every request.
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => "PKR " + Math.round(Number(n) || 0).toLocaleString("en-US");
  const when = (d) => { const x = new Date(d); return isNaN(x) ? "" : x.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }); };
  const day = (d) => { const x = new Date(d); return isNaN(x) ? "" : x.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); };
  const LABEL = { pending: "Order Placed", confirmed: "Order Confirmed", processing: "Processing", packed: "Processing", shipped: "Shipped", in_transit: "In Transit", out_for_delivery: "Out for Delivery", delivered: "Delivered", cancelled: "Cancelled", returned: "Returned or Refunded" };
  const ORDER = ["pending", "confirmed", "processing", "shipped", "in_transit", "out_for_delivery", "delivered", "cancelled", "returned"];
  const PAYL = { pending: "Pending", paid: "Paid", failed: "Failed", refunded: "Refunded", unpaid: "Pending" };
  const COURIERS = ["TCS", "Leopards", "PostEx", "M&P", "Trax", "BlueEX", "Call Courier", "Pakistan Post", "DHL", "FedEx"];
  const store = { get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  let session = store.get("pc_staff"), role = "", filter = { status: "", pay: "", q: "", requests: false }, lastList = null, cur = null, timer;
  const isMgr = () => role === "owner" || role === "manager";

  function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 4200); }
  async function raw(path, opt, token) {
    const res = await fetch("/api/" + path, { ...opt, headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) } });
    let data = null; try { data = await res.json(); } catch (e) {}
    return { res, data };
  }
  async function api(path, body) {
    const opt = body ? { method: "POST", body: JSON.stringify(body) } : {};
    let { res, data } = await raw(path, opt, session && session.token);
    if (res.status === 401 && session && session.refresh) { // login expired: try once to renew it
      const r = await raw("auth", { method: "POST", body: JSON.stringify({ action: "refresh", refresh_token: session.refresh }) });
      if (r.res.ok && r.data.access_token) { session = { ...session, token: r.data.access_token, refresh: r.data.refresh_token || session.refresh }; store.set("pc_staff", session); ({ res, data } = await raw(path, opt, session.token)); }
    }
    if (res.status === 401) { signOut("Please log in again."); throw new Error("Please log in again."); }
    if (!res.ok) throw new Error((data && data.error) || "Something went wrong. Please try again.");
    return data;
  }

  // ---------- login ----------
  function signOut(msg) { session = null; store.set("pc_staff", null); role = ""; $("#desk").hidden = true; $("#waDesk").hidden = true; if ($("#supDesk")) $("#supDesk").hidden = true; $("#tabs").hidden = true; $("#panel").hidden = true; $("#login").hidden = false; $("#logout").hidden = true; $("#who").textContent = ""; $("#loginErr").textContent = msg || ""; }
  $("#loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = new FormData(e.target), btn = e.target.querySelector("button"); btn.disabled = true; $("#loginErr").textContent = "";
    try {
      const { res, data } = await raw("auth", { method: "POST", body: JSON.stringify({ action: "login", email: String(f.get("email") || "").trim(), password: String(f.get("password") || "") }) });
      if (!res.ok) throw new Error((data && data.error) || "Login failed.");
      session = { token: data.access_token, refresh: data.refresh_token, email: data.user && data.user.email }; store.set("pc_staff", session);
      e.target.reset(); await open();
    } catch (x) { $("#loginErr").textContent = x.message; }
    btn.disabled = false;
  });
  $("#logout").onclick = () => signOut("");
  async function open() {
    try { await loadList(); } catch (x) { if (session) signOut(x.message.indexOf("access") >= 0 ? "This login does not have access to the orders desk." : x.message); return; }
    $("#login").hidden = true; $("#tabs").hidden = false; if (window.PCWa) PCWa.show(false); $("#desk").hidden = false; $("#logout").hidden = false; $("#who").textContent = (session.email || "") + (role ? " · " + role : "");
  }

  // ---------- list ----------
  async function loadList() {
    const qs = new URLSearchParams(); if (filter.q) qs.set("q", filter.q); if (filter.status) qs.set("status", filter.status); if (filter.pay) qs.set("payment", filter.pay);
    lastList = await api("admin-orders?" + qs.toString()); role = lastList.role || role; renderList();
  }
  function renderList() {
    const L = lastList, c = { ...L.counts }; c.processing = (c.processing || 0) + (c.packed || 0); delete c.packed;
    const all = Object.values(c).reduce((a, b) => a + b, 0), reqSet = new Set(L.request_orders || []);
    $("#chips").innerHTML = `<button class="chip${!filter.status && !filter.requests ? " on" : ""}" data-chip="">All<b>${all}</b></button>`
      + ORDER.map((s) => `<button class="chip${filter.status === s ? " on" : ""}" data-chip="${s}">${esc(LABEL[s])}<b>${c[s] || 0}</b></button>`).join("")
      + (reqSet.size ? `<button class="chip req${filter.requests ? " on" : ""}" data-chip="__req">Requests waiting<b>${reqSet.size}</b></button>` : "");
    const rows = filter.requests ? L.orders.filter((o) => reqSet.has(o.order_number)) : L.orders;
    $("#count").textContent = rows.length ? `Showing ${rows.length} of ${filter.requests ? rows.length : L.total} orders` : "";
    $("#orders tbody").innerHTML = rows.length ? rows.map((o) => {
      const sh = (o.shipments || [])[0], its = (o.items || []).map((i) => i.product_name + " × " + i.quantity).join(", ");
      return `<tr data-num="${esc(o.order_number)}"><td><strong>${esc(o.order_number)}</strong>${reqSet.has(o.order_number) ? ' <span class="tag bad">Request</span>' : ""}</td><td>${esc(day(o.created_at))}</td>
      <td>${esc(o.ship_name)}<small>${esc(o.ship_phone)}${o.ship_city ? " · " + esc(o.ship_city) : ""}</small></td><td>${esc(its)}${sh && sh.tracking_number ? `<small>${esc(sh.courier || "")} ${esc(sh.tracking_number)}</small>` : ""}</td>
      <td>${statusTag(o.status)}</td><td>${payTag(o.payment_status)}<small>${o.payment_method === "online" ? "Online" : "Cash on delivery"}</small></td><td class="r">${money(o.total)}</td></tr>`;
    }).join("") : '<tr><td colspan="7" class="muted">No orders match.</td></tr>';
  }
  const statusTag = (s) => `<span class="tag ${s === "delivered" ? "ok" : s === "cancelled" || s === "returned" ? "bad" : "g"}">${esc(LABEL[s] || s)}</span>`;
  const payTag = (p) => `<span class="tag ${p === "paid" ? "ok" : p === "failed" || p === "refunded" ? "bad" : ""}">${esc(PAYL[p] || p)}</span>`;
  $("#chips").addEventListener("click", (e) => { const b = e.target.closest("[data-chip]"); if (!b) return; const v = b.dataset.chip; filter.requests = v === "__req"; filter.status = filter.requests ? "" : v; loadList().catch((x) => toast(x.message)); });
  $("#fPay").onchange = (e) => { filter.pay = e.target.value; loadList().catch((x) => toast(x.message)); };
  $("#q").oninput = (e) => { clearTimeout(timer); timer = setTimeout(() => { filter.q = e.target.value.trim(); loadList().catch((x) => toast(x.message)); }, 300); };
  $("#refresh").onclick = () => loadList().then(() => toast("Updated.")).catch((x) => toast(x.message));
  $("#orders tbody").addEventListener("click", (e) => { const tr = e.target.closest("tr[data-num]"); if (tr) openOrder(tr.dataset.num); });

  // ---------- one order ----------
  async function openOrder(num) {
    try { cur = await api("admin-orders?number=" + encodeURIComponent(num)); role = cur.role || role; } catch (x) { return toast(x.message); }
    renderPanel(); $("#panel").hidden = false;
  }
  const mailMsg = (m) => !m ? "" : m.status === "sent" ? " Email sent to the customer." : m.status === "skipped" ? " Email not sent: " + (m.detail || "skipped") + "." : " Email could not be sent.";
  function waLink(o, sh) {
    let p = String(o.ship_phone || "").replace(/\D/g, ""); if (p.startsWith("00")) p = p.slice(2); else if (p.startsWith("0")) p = "92" + p.slice(1);
    const n = o.order_number, name = (o.ship_name || "").split(" ")[0] || "there", pre = `Hello ${name}, `;
    const T = { pending: `thank you for your PSORI CURE order ${n}. We have received it.`, confirmed: `your PSORI CURE order ${n} is confirmed.`, processing: `your order ${n} is being prepared.`,
      shipped: `your order ${n} has shipped${sh && sh.courier ? " with " + sh.courier : ""}${sh && sh.tracking_number ? ". Tracking number: " + sh.tracking_number : ""}.`, in_transit: `your order ${n} is on its way.`,
      out_for_delivery: `your order ${n} is out for delivery today.${o.payment_status === "paid" ? "" : " Please keep " + money(o.total) + " ready."}`, delivered: `your order ${n} has been delivered. Thank you for shopping with PSORI CURE.`,
      cancelled: `your order ${n} has been cancelled.`, returned: `your return for order ${n} has been processed.` };
    return "https://wa.me/" + p + "?text=" + encodeURIComponent(pre + (T[o.status === "packed" ? "processing" : o.status] || `here is an update on order ${n}.`));
  }
  function invoice(o) {
    const row = (i) => `<tr><td>${esc(i.product_name)}</td><td class="r">${Number(i.quantity)}</td><td class="r">${money(i.unit_price)}</td><td class="r">${money(i.line_total)}</td></tr>`;
    const addr = [o.ship_line1, o.ship_city, o.ship_province, o.ship_postal].filter(Boolean).map(esc).join(", "), ln = (l, v) => `<tr><td colspan="3" class="r">${l}</td><td class="r">${v}</td></tr>`;
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Invoice ${esc(o.order_number)} | PSORI CURE</title><style>body{font:15px/1.5 Arial,sans-serif;color:#111;margin:0;padding:32px;max-width:760px;margin-inline:auto}h1{font:600 28px Georgia,serif;margin:0;letter-spacing:.04em}.bar{height:3px;background:#c9a43a;margin:12px 0 22px}.top{display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap}.muted{color:#555}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{padding:9px 6px;border-bottom:1px solid #ddd;text-align:left}th{font-size:12px;text-transform:uppercase;color:#555}.r{text-align:right}.tot td{font-weight:700;border-bottom:0;font-size:16px}.foot{margin-top:28px;font-size:12px;color:#555}button{margin-top:24px;padding:10px 18px;background:#111;color:#e0bf55;border:0;border-radius:3px;cursor:pointer}@media print{button{display:none}body{padding:0}}</style></head><body>
<div class="top"><div><h1>PSORI CURE</h1><div class="muted">Care for psoriasis-prone skin</div></div><div style="text-align:right"><strong>INVOICE</strong><br>${esc(o.order_number)}<br><span class="muted">${esc(day(o.created_at))}</span></div></div><div class="bar"></div>
<div class="top"><div><strong>Billed to</strong><br>${esc(o.ship_name)}<br>${esc(o.ship_phone)}${o.email ? "<br>" + esc(o.email) : ""}</div><div><strong>Delivery address</strong><br>${addr}</div><div><strong>Payment</strong><br>${o.payment_status === "paid" ? "Paid" : o.payment_status === "refunded" ? "Refunded" : "Cash on delivery"}<br><span class="muted">Status: ${esc(LABEL[o.status] || o.status)}</span></div></div>
<table><thead><tr><th>Product</th><th class="r">Qty</th><th class="r">Price</th><th class="r">Amount</th></tr></thead><tbody>${(o.items || []).map(row).join("")}${ln("Subtotal", money(o.subtotal))}${Number(o.discount_total) ? ln("Discount", "− " + money(o.discount_total)) : ""}${ln("Delivery", Number(o.shipping_fee) ? money(o.shipping_fee) : "Free")}<tr class="tot"><td colspan="3" class="r">Total</td><td class="r">${money(o.total)}</td></tr></tbody></table>
<p class="foot">Thank you for shopping with PSORI CURE. Our products are skincare, not a medical treatment.</p><button onclick="window.print()">Print or save as PDF</button></body></html>`;
    const url = URL.createObjectURL(new Blob([html], { type: "text/html" })); if (!window.open(url, "_blank")) toast("Please allow pop-ups to see the invoice."); setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  function renderPanel() {
    const { order: o, events, requests, notifications } = cur, sh = (o.shipments || [])[0] || {}, mgr = isMgr(), pending = requests.filter((r) => r.status === "pending");
    const before = ["pending", "confirmed", "processing", "packed"].includes(o.status), stat = o.status === "packed" ? "processing" : o.status;
    $("#panelBody").innerHTML = `<div class="row" style="align-items:center"><h2 style="flex:1">${esc(o.order_number)} ${statusTag(o.status)} ${payTag(o.payment_status)}</h2><button class="btn small ghost close" data-act="close">Close</button></div>
    ${cur.mail_configured ? "" : '<div class="note" style="background:rgba(212,179,73,.1);border:1px solid var(--line);border-radius:4px;padding:.6rem .8rem;font-size:.85rem">Email is not set up yet, so customers are not emailed. Add BREVO_API_KEY and MAIL_FROM in Vercel to turn it on. You can still message customers on WhatsApp below.</div>'}
    <section><h3>Customer</h3><div class="kv"><span>Name</span><span>${esc(o.ship_name)}</span><span>Phone</span><span>${esc(o.ship_phone)}</span>${o.email ? `<span>Email</span><span>${esc(o.email)}</span>` : ""}
      <span>Address</span><span>${[o.ship_line1, o.ship_city, o.ship_province, o.ship_postal].filter(Boolean).map(esc).join(", ")}</span><span>Placed</span><span>${esc(when(o.created_at))}</span><span>Payment</span><span>${o.payment_method === "online" ? "Online" : "Cash on delivery"}</span>${o.notes ? `<span>Note</span><span>${esc(o.notes)}</span>` : ""}</div>
      <div class="row"><a class="btn small ghost" href="${esc(waLink(o, sh))}" target="_blank" rel="noopener" style="text-decoration:none;text-align:center">Message on WhatsApp</a><button class="btn small ghost" data-act="invoice">Invoice</button></div></section>
    <section><h3>Items</h3><ul class="items">${(o.items || []).map((i) => `<li><span>${esc(i.product_name)} × ${Number(i.quantity)}</span><span>${money(i.line_total)}</span></li>`).join("")}
      <li><span class="muted">Delivery</span><span>${Number(o.shipping_fee) ? money(o.shipping_fee) : "Free"}</span></li>${Number(o.discount_total) ? `<li><span class="muted">Discount</span><span>− ${money(o.discount_total)}</span></li>` : ""}<li><strong>Total</strong><strong>${money(o.total)}</strong></li></ul></section>
    ${pending.map((r) => `<section><h3>${r.kind === "cancel" ? "Cancellation" : "Return"} request</h3><div class="req-card"><span>${esc(r.reason || "No reason given")}</span><span class="muted">${esc(when(r.created_at))}</span>
      ${mgr ? `<div class="row"><label>Refund amount (PKR)${o.payment_status === "paid" ? "" : " — not paid, so none"}<input data-f="refund" type="number" min="0" max="${Number(o.total)}" value="${o.payment_status === "paid" ? Number(o.total) : ""}" ${o.payment_status === "paid" ? "" : "disabled"}></label><label>Note<input data-f="rnote" maxlength="300"></label></div>
      <div class="row"><button class="btn small" data-act="approve" data-id="${r.id}">Approve</button><button class="btn small danger" data-act="reject" data-id="${r.id}">Reject</button></div>` : '<span class="muted">Only owners and managers can decide this.</span>'}</div></section>`).join("")}
    <section><h3>Status</h3><div class="row"><label>Move this order to<select data-f="status">${ORDER.map((s) => `<option value="${s}"${s === stat ? " selected" : ""}>${esc(LABEL[s])}</option>`).join("")}</select></label><label>Note (optional)<input data-f="note" maxlength="300"></label></div>
      <label class="chk"><input type="checkbox" data-f="notify" checked> Email the customer (shipped, out for delivery, delivered, cancelled and returned send an email)</label><div class="row"><button class="btn" data-act="status">Update status</button></div></section>
    <section><h3>Courier and tracking</h3><p class="muted" style="font-size:.85rem">Entered by hand. Customers see these details as “updated by our team”, not as live tracking.</p>
      <div class="row"><label>Courier<input data-f="courier" list="couriers" value="${esc(sh.courier || "")}" maxlength="60"></label><label>Tracking number<input data-f="tn" value="${esc(sh.tracking_number || "")}" maxlength="60"></label></div>
      <datalist id="couriers">${COURIERS.map((c) => `<option value="${esc(c)}">`).join("")}</datalist>
      <label>Courier tracking link (optional, https)<input data-f="turl" value="${esc(sh.tracking_url || "")}" maxlength="300" placeholder="https://"></label>
      ${before ? '<label class="chk"><input type="checkbox" data-f="markship"> Also mark the order as Shipped (emails the customer)</label>' : ""}<div class="row"><button class="btn" data-act="shipment">Save courier details</button></div></section>
    <section><h3>Payment</h3>${mgr ? `<div class="row"><label>Payment status<select data-f="pay">${["pending", "paid", "failed", "refunded"].map((p) => `<option value="${p}"${p === o.payment_status || (p === "pending" && o.payment_status === "unpaid") ? " selected" : ""}>${esc(PAYL[p])}</option>`).join("")}</select></label><button class="btn" data-act="payment">Update payment</button></div>
      ${o.payment_status !== "paid" && o.payment_method !== "online" ? '<button class="btn small ghost" data-act="markpaid">Cash received: mark as paid</button>' : ""}` : '<span class="muted">Only owners and managers can change payment status.</span>'}</section>
    ${mgr && ["shipped", "in_transit", "out_for_delivery", "delivered"].includes(o.status) ? `<section><h3>Record a return and refund</h3><p class="muted" style="font-size:.85rem">This records the return in our system. Send the money back through your bank or payment account yourself.</p>
      <div class="row"><label>Refund amount (PKR)<input data-f="ramt" type="number" min="0" max="${Number(o.total)}" value="${o.payment_status === "paid" ? Number(o.total) : 0}"></label><label>Reason<input data-f="rreason" maxlength="300"></label></div><div class="row"><button class="btn danger" data-act="refund">Record return</button></div></section>` : ""}
    <section><h3>Timeline</h3>${events.length ? `<ul class="tl">${events.map((e) => `<li><span>${esc(LABEL[e.status] || e.status)}${e.note ? ` <small>— ${esc(e.note)}</small>` : ""}</span><small>${esc(when(e.created_at))}</small></li>`).join("")}</ul>` : '<span class="muted">No timeline yet.</span>'}</section>
    ${requests.length ? `<section><h3>Past requests</h3><ul class="tl">${requests.filter((r) => r.status !== "pending").map((r) => `<li><span>${r.kind === "cancel" ? "Cancellation" : "Return"}: ${esc(r.status)}${r.refund_amount ? " · refund " + money(r.refund_amount) : ""}</span><small>${esc(when(r.created_at))}</small></li>`).join("")}</ul></section>` : ""}
    <section><h3>Emails sent</h3>${notifications.length ? `<ul class="tl">${notifications.map((n) => `<li><span>${esc(n.kind.replace(/_/g, " "))} · ${esc(n.status)}${n.detail ? ` <small>— ${esc(n.detail)}</small>` : ""}</span><small>${esc(when(n.created_at))}</small></li>`).join("")}</ul>` : '<span class="muted">No emails yet.</span>'}</section>`;
  }
  async function act(body, msg) {
    try {
      const r = await api("admin-orders", { order_number: cur.order.order_number, ...body });
      toast((msg || "Saved.") + mailMsg(r.mail)); await openOrder(cur.order.order_number); loadList().catch(() => {});
    } catch (x) { toast(x.message); }
  }
  $("#panel").addEventListener("click", async (e) => {
    if (e.target.id === "panel") { $("#panel").hidden = true; return; }
    const b = e.target.closest("[data-act]"); if (!b) return;
    const f = (k) => { const el = $("#panelBody [data-f=" + k + "]"); return el ? (el.type === "checkbox" ? el.checked : el.value.trim()) : ""; }, a = b.dataset.act;
    if (a === "close") $("#panel").hidden = true;
    else if (a === "invoice") invoice(cur.order);
    else if (a === "status") act({ action: "status", status: f("status"), note: f("note"), notify: f("notify") }, "Status updated.");
    else if (a === "shipment") act({ action: "shipment", courier: f("courier"), tracking_number: f("tn"), tracking_url: f("turl"), mark_shipped: f("markship") }, "Courier details saved.");
    else if (a === "payment") act({ action: "payment", payment_status: f("pay") }, "Payment updated.");
    else if (a === "markpaid") act({ action: "payment", payment_status: "paid" }, "Marked as paid.");
    else if (a === "approve" || a === "reject") {
      if (a === "reject" && !confirm("Reject this request?")) return;
      act({ action: "request.resolve", id: Number(b.dataset.id), decision: a, refund_amount: f("refund"), admin_note: f("rnote") }, a === "approve" ? "Request approved." : "Request rejected.");
    } else if (a === "refund") { if (confirm("Record this return and refund?")) act({ action: "refund", refund_amount: f("ramt"), note: f("rreason") }, "Return recorded."); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") $("#panel").hidden = true; });

  window.PCAdmin = { api, toast, esc, when, isMgr, role: () => role };
  if (session && session.token) open(); else signOut("");
})();
