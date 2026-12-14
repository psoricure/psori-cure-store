// Vercel adapter: runs the existing Netlify-style functions in Netlify/Functions
// URL /api/<name>  ->  Netlify/Functions/<name>.js  (exports.handler)
const path = require("path");

module.exports = async (req, res) => {
  const query = { ...(req.query || {}) };
  const name = String(query.name || "");
  delete query.name;

  // only plain names; hide helper files such as _lib
  if (!/^[a-zA-Z0-9-]+$/.test(name)) {
    return res.status(404).json({ error: "Not found" });
  }

  let mod;
  try {
    mod = require(path.join(process.cwd(), "Netlify", "Functions", name + ".js"));
  } catch (e) {
    return res.status(404).json({ error: "Not found" });
  }
  if (!mod || typeof mod.handler !== "function") {
    return res.status(404).json({ error: "Not found" });
  }

  let body = req.body;
  if (body === undefined || body === null) body = "";
  else if (typeof body !== "string") body = JSON.stringify(body);

  const headers = { ...req.headers };
  const fwd = String(headers["x-forwarded-for"] || "").split(",")[0].trim();
  if (fwd && !headers["x-nf-client-connection-ip"]) {
    headers["x-nf-client-connection-ip"] = fwd;
  }

  const event = {
    httpMethod: req.method,
    path: "/api/" + name,
    rawUrl: req.url,
    headers,
    queryStringParameters: query,
    body,
    isBase64Encoded: false,
  };

  try {
    const out = (await mod.handler(event, {})) || {};
    const h = out.headers || {};
    Object.keys(h).forEach((k) => res.setHeader(k, h[k]));
    if (out.multiValueHeaders) {
      Object.keys(out.multiValueHeaders).forEach((k) => res.setHeader(k, out.multiValueHeaders[k]));
    }
    res.status(out.statusCode || 200);
    if (out.isBase64Encoded) return res.send(Buffer.from(out.body || "", "base64"));
    return res.send(out.body === undefined ? "" : out.body);
  } catch (err) {
    console.error("function error:", name, err);
    return res.status(500).json({ error: "Server error" });
  }
};
