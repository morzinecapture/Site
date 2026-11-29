"use strict";

const { createHmac } = require("node:crypto");
const { z } = require("zod");

const contact = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.union([z.string().trim().max(180).email(), z.literal("")]).optional(),
  phone: z.union([z.string().trim().regex(/^[+\d][\d ().-]{5,29}$/), z.literal("")]).optional(),
}).strict().refine(value => Boolean(value.email || value.phone));

const request = z.object({
  action: z.enum(["part_order", "appointment_request"]),
  requestId: z.string().uuid(),
  contact,
  device: z.string().trim().min(1).max(160),
  part: z.string().trim().max(160).optional(),
  message: z.string().trim().max(1500).optional(),
}).strict().refine(value => value.action !== "part_order" || Boolean(value.part));

const bodyLimit = 12288;
async function parseBody(req) {
  if (Number(req.headers["content-length"]) > bodyLimit) return { status: 413 };
  let raw = req.body;
  if (raw === undefined) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      const buffer = Buffer.from(chunk);
      size += buffer.length;
      if (size > bodyLimit) return { status: 413 };
      chunks.push(buffer);
    }
    raw = Buffer.concat(chunks).toString("utf8");
  }
  if (Buffer.isBuffer(raw)) raw = raw.toString("utf8");
  const json = typeof raw === "string" ? raw : JSON.stringify(raw);
  if (Buffer.byteLength(json) > bodyLimit) return { status: 413 };
  const result = request.safeParse(JSON.parse(json));
  return result.success ? { value: result.data } : { status: 400 };
}

function sameOrigin(req) {
  const host = req.headers.host;
  const allowed = ["www.morzinecapture.fr", "morzinecapture.fr", "morzinecapture.vercel.app",
    process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.VERCEL_BRANCH_URL];
  const site = req.headers["sec-fetch-site"];
  return Boolean(host) && allowed.includes(host) && req.headers.origin === "https://" + host &&
    (!site || site === "same-origin");
}

async function submitToMetia(input, clientAddress) {
  const secret = process.env.MORZINE_VITRINE_INTAKE_KEY;
  const anon = process.env.SUPABASE_ANON_KEY;
  const base = new URL(process.env.SUPABASE_URL);
  if (process.env.VERCEL_ENV !== "production" || !anon || !/^[a-f0-9]{64}$/.test(secret || "") ||
      base.protocol !== "https:" || base.username || base.password) throw Error("unavailable");
  const hash = createHmac("sha256", secret).update("morzine-vitrine:" + clientAddress).digest("hex");
  const response = await fetch(new URL("/rest/v1/rpc/morzine_retail_submit", base), {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { "Content-Type": "application/json", apikey: anon, Authorization: "Bearer " + anon,
      "x-morzine-vitrine-key": secret },
    body: JSON.stringify({ p_input: input, p_ip_hash: hash }),
  });
  return { ok: response.ok, data: await response.json() };
}

module.exports = async function demandes(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");
  function send(status, data) {
    res.statusCode = status;
    res.end(JSON.stringify(data));
  }
  const params = new URL(req.url, "http://localhost").searchParams;
  if (req.method === "GET" && params.size === 1 && params.get("etat") === "reception") {
    try {
      // The RPC authenticates before validating input. An empty request can never create a record.
      const probe = await submitToMetia({}, "readiness");
      if (!probe.ok && probe.data?.message === "invalid_request") return send(200, { ready: true });
    } catch { /* The connection or its configuration is unavailable. */ }
    return send(503, { ready: false });
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return send(405, { error: "method_not_allowed" });
  }
  if (!sameOrigin(req)) return send(403, { error: "origin_not_allowed" });
  if (params.size) return send(400, { error: "invalid_request" });
  if (req.headers["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json")
    return send(415, { error: "invalid_request" });
  let input;
  try {
    const body = await parseBody(req);
    if (!body.value) return send(body.status, { error: "invalid_request" });
    input = body.value;
  } catch { return send(400, { error: "invalid_request" }); }
  try {
    const address = req.headers["x-vercel-forwarded-for"] || req.headers["x-forwarded-for"] || req.socket.remoteAddress;
    const { ok, data } = await submitToMetia({
      ...input, action: input.action === "appointment_request" ? "booking_request" : "part_order",
    }, String(address || "unknown").split(",")[0].trim());
    if (ok && /^MC-[A-F0-9]{32}$/.test(data?.reference)) return send(200, { reference: data.reference });
    if (!ok && data?.message === "rate_limited") {
      res.setHeader("Retry-After", "3600");
      return send(429, { error: "rate_limited" });
    }
    if (!ok && data?.message === "idempotency_conflict") return send(409, { error: "request_changed" });
    if (!ok && data?.message === "invalid_request") return send(400, { error: "invalid_request" });
  } catch { /* Leave the client free to retry the same request ID. */ }
  return send(503, { error: "unavailable" });
};
