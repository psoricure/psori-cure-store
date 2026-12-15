// Public list of delivery countries, cities and free-shipping limits for the checkout form. No secrets.
const { json } = require("./_lib");
const { loadTables, rates } = require("./_checkout");

exports.handler = async (event) => {
  if (event.httpMethod !== "GET") return json(405, { error: "Method not allowed." });
  const t = await loadTables();
  const online = !!(process.env.SAFEPAY_API_KEY && process.env.SAFEPAY_SECRET);
  const out = { online_payments: online, countries: [{ code: "PK", name: "Pakistan", free_over: null, est: "", international: false }], cities: [] };
  if (t) {
    out.countries = t.zones.filter(z => z.is_active).map(z => ({ code: z.country_code, name: z.country_name, free_over: z.free_over == null ? null : Number(z.free_over),
      international: z.country_code !== "PK", customs_note: z.country_code !== "PK" ? (z.customs_note || "") : "" }));
    out.cities = t.cities.filter(c => c.country_code === "PK").map(c => c.city);
  }
  const fx = await rates();
  out.fx = fx;
  return json(200, out, { "Cache-Control": "public, max-age=60, s-maxage=300" });
};
