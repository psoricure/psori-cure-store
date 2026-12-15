// WhatsApp settings and the WhatsApp Business Cloud API (official Meta API).
// Nothing here talks to Meta until you add the secrets in Vercel (WA_ACCESS_TOKEN, WA_PHONE_NUMBER_ID).
// "Working" is only shown after a real test message was accepted by Meta (see admin-whatsapp.js "test").
const { sb, enc } = require("./_lib");

const KEY = "whatsapp_config";
const DEFAULT_NUMBER = "923701242646";
const DEFAULT_GREETING = "Hello PSORI CURE! I would like to know more about your skincare products.";
const KINDS = ["order_placed", "shipped", "delivered"];
const NUMBER = /^[1-9][0-9]{9,14}$/;
const TEMPLATE = /^[a-z0-9_]{1,100}$/;
const LANG = /^[a-z]{2}(_[A-Z]{2})?$/;

const defaults = () => ({
  enabled: true, number: DEFAULT_NUMBER, greeting: DEFAULT_GREETING, support_hours: "", fallback_email: "", ai_reply: false,
  notify: { order_placed: false, shipped: false, delivered: false },
  templates: { order_placed: { name: "", lang: "en" }, shipped: { name: "", lang: "en" }, delivered: { name: "", lang: "en" } },
  last_test: null
});

// 03xx..., +92..., 92... all become 92xxxxxxxxxx (digits only, as wa.me needs)
function normNumber(v) {
  let d = String(v || "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = "92" + d.slice(1);
  return NUMBER.test(d) ? d : "";
}

async function getConfig() {
  const d = defaults();
  try {
    const r = await sb("/rest/v1/settings?select=value&key=eq." + KEY);
    const raw = r.ok && r.data && r.data[0] && r.data[0].value;
    if (raw) {
      const s = JSON.parse(raw);
      return { ...d, ...s, notify: { ...d.notify, ...(s.notify || {}) }, templates: { ...d.templates, ...(s.templates || {}) },
        number: normNumber(s.number) || d.number };
    }
  } catch (e) { /* missing table or bad JSON: use the defaults */ }
  return d;
}

async function saveConfig(cfg) {
  const value = JSON.stringify(cfg);
  const r = await sb("/rest/v1/settings?key=eq." + KEY, { method: "PATCH", prefer: "return=representation", body: { value } });
  if (r.ok && r.data && r.data.length) return true;
  const ins = await sb("/rest/v1/settings", { method: "POST", body: { key: KEY, value } });
  return ins.ok;
}

// ---- Cloud API ----
const envReady = () => !!(process.env.WA_ACCESS_TOKEN && process.env.WA_PHONE_NUMBER_ID);
const graph = () => (process.env.WA_GRAPH_URL || "https://graph.facebook.com/v21.0").replace(/\/+$/, "");
const envChecklist = () => ({
  WA_ACCESS_TOKEN: !!process.env.WA_ACCESS_TOKEN, WA_PHONE_NUMBER_ID: !!process.env.WA_PHONE_NUMBER_ID,
  WA_VERIFY_TOKEN: !!process.env.WA_VERIFY_TOKEN, WA_APP_SECRET: !!process.env.WA_APP_SECRET
});
// not_connected: no secrets | untested: secrets set but no accepted test message | working: Meta accepted a test message
const apiState = (cfg) => !envReady() ? "not_connected" : cfg.last_test && cfg.last_test.ok ? "working" : "untested";

async function post(payload) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetch(graph() + "/" + encodeURIComponent(process.env.WA_PHONE_NUMBER_ID) + "/messages", { method: "POST", signal: ctl.signal,
      headers: { Authorization: "Bearer " + process.env.WA_ACCESS_TOKEN, "Content-Type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", ...payload }) });
    let data = null; try { data = await res.json(); } catch (e) {}
    if (res.ok) return { ok: true, id: data && data.messages && data.messages[0] && data.messages[0].id };
    return { ok: false, error: String((data && data.error && data.error.message) || ("HTTP " + res.status)).slice(0, 200) };
  } catch (e) { return { ok: false, error: e.name === "AbortError" ? "timed out" : String(e.message).slice(0, 200) }; }
  finally { clearTimeout(t); }
}
const sendTemplate = (to, name, lang, params) => post({ to, type: "template", template: { name, language: { code: lang || "en" },
  components: params && params.length ? [{ type: "body", parameters: params.map((p) => ({ type: "text", text: String(p).slice(0, 200) })) }] : [] } });
const sendText = (to, body) => post({ to, type: "text", text: { preview_url: false, body: String(body).slice(0, 1000) } });

// Order messages. Variables: order_placed {{1}} first name, {{2}} order number | shipped {{1}} name, {{2}} order number, {{3}} courier, {{4}} tracking number | delivered {{1}} name, {{2}} order number
// Only sent when: the owner switched it on, the API passed a real test, a template name is set, and the customer agreed ("Contact me on WhatsApp" saved in their account).
async function notifyOrder(kind, orderNumber) {
  if (!KINDS.includes(kind)) return null;
  const cfg = await getConfig();
  if (!cfg.notify[kind]) return null;
  let result = { status: "skipped", detail: "WhatsApp API is not connected" }, to = "";
  try {
    const t = cfg.templates[kind] || {};
    if (apiState(cfg) !== "working") result = { status: "skipped", detail: envReady() ? "WhatsApp API has not passed a test message yet" : "WhatsApp API is not connected" };
    else if (!TEMPLATE.test(t.name || "")) result = { status: "skipped", detail: "No approved template name set for this message" };
    else {
      const o = await sb("/rest/v1/orders?select=ship_name,ship_phone,customer_id,shipments(courier,tracking_number)&order_number=eq." + enc(orderNumber));
      const ord = o.ok && o.data && o.data[0];
      if (!ord) result = { status: "skipped", detail: "Unknown order" };
      else {
        let consent = false;
        if (ord.customer_id) { const p = await sb("/rest/v1/customer_preferences?select=notify_whatsapp&customer_id=eq." + enc(ord.customer_id)); consent = !!(p.ok && p.data && p.data[0] && p.data[0].notify_whatsapp === true); }
        to = normNumber(ord.ship_phone);
        if (!consent) result = { status: "skipped", detail: "Customer has not agreed to WhatsApp messages" };
        else if (!to) result = { status: "skipped", detail: "No valid WhatsApp number on this order" };
        else {
          const sh = (ord.shipments || [])[0] || {}, name = String(ord.ship_name || "").split(" ")[0] || "Customer";
          const params = kind === "shipped" ? [name, orderNumber, sh.courier || "our courier", sh.tracking_number || "to be added"] : [name, orderNumber];
          const r = await sendTemplate(to, t.name, t.lang, params);
          result = r.ok ? { status: "sent", detail: null } : { status: "failed", detail: r.error };
        }
      }
    }
    await sb("/rest/v1/order_notifications", { method: "POST", body: { order_number: orderNumber, channel: "whatsapp", kind, recipient: to ? "+" + to.slice(0, 4) + "******" : null, status: result.status, detail: result.detail } });
  } catch (e) { console.error("WhatsApp notify error:", e.message); result = { status: "failed", detail: "Unexpected error" }; }
  return { kind, ...result };
}

module.exports = { KEY, KINDS, TEMPLATE, LANG, defaults, normNumber, getConfig, saveConfig, envReady, envChecklist, apiState, sendTemplate, sendText, notifyOrder };
