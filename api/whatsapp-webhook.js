// Vercel entry for the WhatsApp webhook. It keeps the exact raw request body, because Meta's signature must be
// checked against the untouched bytes (the shared adapter in handler.js re-writes JSON bodies).
const path = require("path");
module.exports.config = { api: { bodyParser: false } };
module.exports = async (req, res) => {
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > 1e6) return res.status(413).end("Too large"); chunks.push(c); }
  const mod = require(path.join(process.cwd(), "Netlify", "Functions", "whatsapp-webhook.js"));
  const out = await mod.handler({ httpMethod: req.method, headers: { ...req.headers }, body: Buffer.concat(chunks).toString("utf8"), queryStringParameters: { ...(req.query || {}) } });
  Object.entries(out.headers || {}).forEach(([k, v]) => res.setHeader(k, v));
  res.status(out.statusCode).send(out.body || "");
};
module.exports.config = { api: { bodyParser: false } };
