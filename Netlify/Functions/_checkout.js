// Shared checkout rules: shipping, tax, delivery estimates and currency. Used by quote, create-order and shipping-info.
const { sb } = require("./_lib");

const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const round2 = n => Math.round(n * 100) / 100;
const normCity = s => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
const normCountry = s => { const c = String(s || "PK").trim().toUpperCase(); return /^[A-Z]{2}$/.test(c) ? c : "PK"; };

// Reads the shipping tables. Returns null if they do not exist yet, so the shop keeps working with the old flat fee.
let cache = null, cacheAt = 0;
async function loadTables() {
  if (cache && Date.now() - cacheAt < 60 * 1000) return cache;
  const z = await sb("/rest/v1/shipping_zones?select=*&order=sort_order.asc,country_name.asc");
  if (!z.ok || !Array.isArray(z.data)) return null;
  const c = await sb("/rest/v1/shipping_city_rates?select=*&is_active=eq.true&order=city.asc");
  cache = { zones: z.data, cities: c.ok && Array.isArray(c.data) ? c.data : [] };
  cacheAt = Date.now();
  return cache;
}
const resetCache = () => { cache = null; cacheAt = 0; };

const days = (a, b) => { a = num(a); b = num(b); return !a && !b ? "" : (a === b ? a + " business days" : a + "–" + b + " business days"); };

// merch = amount after discounts, before delivery. Returns null when the tables are missing (caller keeps the old fee).
async function shipping({ country, city, merch }) {
  const t = await loadTables();
  if (!t) return null;
  const cc = normCountry(country);
  const zone = t.zones.find(z => z.country_code === cc && z.is_active);
  const label = (t.zones.find(z => z.country_code === cc) || {}).country_name || cc;
  if (!zone) return { ok: false, country: cc, error: "Sorry, we do not deliver to " + label + " yet. Please message us on WhatsApp and we will see what we can do." };
  if (zone.restriction_note && /^BLOCK:/i.test(zone.restriction_note)) return { ok: false, country: cc, error: zone.restriction_note.replace(/^BLOCK:\s*/i, "") };
  let fee = num(zone.base_fee), freeOver = zone.free_over == null ? null : num(zone.free_over), est = days(zone.est_days_min, zone.est_days_max), area = zone.country_name;
  if (cc === "PK" && city) {
    const r = t.cities.find(x => x.country_code === "PK" && normCity(x.city) === normCity(city));
    if (r) { fee = num(r.fee); freeOver = r.free_over == null ? freeOver : num(r.free_over); est = days(r.est_days_min, r.est_days_max); area = r.city; }
  }
  const free = freeOver != null && merch >= freeOver;
  const taxRate = num(zone.tax_rate);
  return {
    ok: true, country: cc, country_name: zone.country_name, area,
    fee: free ? 0 : round2(fee), free_over: freeOver, free_shipping: free,
    away_from_free: freeOver != null && !free ? round2(freeOver - merch) : 0,
    est_delivery: est, tax: taxRate > 0 ? round2(merch * taxRate / 100) : 0, tax_rate: taxRate, tax_label: zone.tax_label || "Tax",
    international: cc !== "PK", customs_note: cc !== "PK" ? (zone.customs_note || "") : "",
    restriction_note: zone.restriction_note && !/^BLOCK:/i.test(zone.restriction_note) ? zone.restriction_note : ""
  };
}

// Applies shipping + tax to a quote or order result from the database. All money is PKR.
async function applyShipping(q, { country, city }) {
  const merch = round2(num(q.total) - num(q.shipping_fee));
  const s = await shipping({ country, city, merch });
  if (!s) return { ...q, merch, country: normCountry(country), shipping: null };
  if (!s.ok) return { ...q, merch, country: s.country, shipping_error: s.error, shipping: s };
  const total = round2(merch + s.fee + s.tax);
  return { ...q, merch, country: s.country, shipping_fee: s.fee, tax: s.tax, tax_label: s.tax_label, tax_rate: s.tax_rate,
    total, est_delivery: s.est_delivery, customs_note: s.customs_note, restriction_note: s.restriction_note,
    free_over: s.free_over, away_from_free: s.away_from_free, international: s.international, shipping: s };
}

// ---- exchange rates (free ExchangeRate-API open endpoint, once a day) ----
const FX_URL = () => process.env.FX_URL || "https://open.er-api.com/v6/latest/PKR";
const CURRENCIES = ["PKR", "USD", "EUR", "GBP", "AED", "SAR", "CAD", "AUD"];
let fx = null, fxAt = 0;
async function rates() {
  if (fx && Date.now() - fxAt < 6 * 3600 * 1000) return fx;
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 5000);
    const res = await fetch(FX_URL(), { signal: ctl.signal }); clearTimeout(t);
    const d = await res.json();
    if (d && d.result === "success" && d.rates) {
      const r = { PKR: 1 }; CURRENCIES.forEach(c => { if (num(d.rates[c]) > 0) r[c] = num(d.rates[c]); });
      fx = { base: "PKR", rates: r, updated_utc: d.time_last_update_utc || null, next_update_utc: d.time_next_update_utc || null, source: "ExchangeRate-API", source_url: "https://www.exchangerate-api.com" };
      fxAt = Date.now(); return fx;
    }
  } catch (e) { console.error("Exchange rate fetch failed:", e.message); }
  return fx; // last good copy (or null)
}

module.exports = { num, round2, normCountry, loadTables, resetCache, shipping, applyShipping, rates, CURRENCIES };
