// Exchange rates for the currency selector (display only: orders are always charged in PKR).
const { json } = require("./_lib");
const { rates } = require("./_checkout");

exports.handler = async (event) => {
  if (event.httpMethod !== "GET") return json(405, { error: "Method not allowed." });
  const r = await rates();
  if (!r) return json(503, { error: "Exchange rates are not available right now." });
  return json(200, r, { "Cache-Control": "public, max-age=300, s-maxage=3600" });
};
