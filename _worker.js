// Cloudflare Pages Advanced Mode Worker (_worker.js)
// Serves static assets via env.ASSETS and handles POST /api/booking-request and POST /api/contact with KV storage.
// Preview hardening (2026-12-29): security + noindex headers on every response, restricted CORS,
// 16 KB payload limit, and honest failure (HTTP 500) when a submission cannot be stored.

const ALLOWED_ORIGINS = new Set([
  "https://karinemegerdoomiantest.doomshq.com",
  "https://karinemegerdoomiantest.pages.dev",
]);

const MAX_BYTES = 16 * 1024;

const SECURITY_HEADERS = {
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

function corsHeaders(request) {
  const origin = request.headers.get("origin");
  const headers = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function jsonResponse(request, data, status) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders(request) });
}

function withSecurityHeaders(response) {
  const res = new Response(response.body, response);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.headers.set(k, v);
  return res;
}

function makeRef(prefix) {
  const now = new Date();
  const stamp = now.toISOString().slice(0, 10).replace(/-/g, "");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return { now, referenceId: `${prefix}-${stamp}-${rand}` };
}

class BodyError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readJsonBody(request) {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BYTES) throw new BodyError(413, "Request is too large.");
  if (!request.body) throw new BodyError(400, "Missing request body.");
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      try { await reader.cancel(); } catch (_) {}
      throw new BodyError(413, "Request is too large.");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) { bytes.set(c, offset); offset += c.byteLength; }
  let body;
  try {
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch (_) {
    throw new BodyError(400, "Invalid JSON.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new BodyError(400, "Expected a JSON object.");
  }
  return body;
}

function guardApiRequest(request) {
  const origin = request.headers.get("origin");
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse(request, { ok: false, error: "Submission origin not allowed." }, 403);
  }
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }
  if (request.method !== "POST") {
    return jsonResponse(request, { ok: false, error: "Method not allowed." }, 405);
  }
  const ct = request.headers.get("content-type") || "";
  if (!ct.includes("application/json")) {
    return jsonResponse(request, { ok: false, error: "Expected application/json." }, 400);
  }
  return null;
}

async function storeRecord(env, key, record) {
  if (record.test) return true; // Explicit test submissions are validated but not stored.
  if (!env || !env.KARINE_BOOKING_REQUESTS) return false;
  try {
    await env.KARINE_BOOKING_REQUESTS.put(key, JSON.stringify(record), { expirationTtl: 60 * 60 * 24 * 365 });
    return true;
  } catch (_) {
    return false;
  }
}

async function handleBooking(request, env) {
  const guard = guardApiRequest(request);
  if (guard) return guard;
  try {
    let body;
    try {
      body = await readJsonBody(request);
    } catch (err) {
      if (err instanceof BodyError) return jsonResponse(request, { ok: false, error: err.message }, err.status);
      throw err;
    }
    if (body.website && String(body.website).trim() !== "") {
      return jsonResponse(request, { ok: true, referenceId: "KM-FILTERED", message: "Request received." }, 200);
    }
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim();
    const engagementType = String(body.engagementType || "").trim();
    const consent = Boolean(body.consent);

    if (name.length < 2) {
      return jsonResponse(request, { ok: false, error: "Please provide your full name." }, 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse(request, { ok: false, error: "Please provide a valid email address." }, 400);
    }
    if (!engagementType) {
      return jsonResponse(request, { ok: false, error: "Please select an engagement type." }, 400);
    }
    if (!consent) {
      return jsonResponse(request, { ok: false, error: "Please confirm the privacy acknowledgment." }, 400);
    }

    const { now, referenceId } = makeRef("KM");
    const record = {
      referenceId,
      receivedAt: now.toISOString(),
      name: name.slice(0, 120),
      email: email.slice(0, 160),
      organization: String(body.organization || "").trim().slice(0, 160),
      engagementType: engagementType.slice(0, 80),
      targetDate: String(body.targetDate || "").trim().slice(0, 40),
      format: String(body.format || "").trim().slice(0, 60),
      budget: String(body.budget || "").trim().slice(0, 60),
      notes: String(body.notes || "").trim().slice(0, 2000),
      test: Boolean(body._test),
    };

    const stored = await storeRecord(env, `booking:${referenceId}`, record);
    if (!stored) {
      return jsonResponse(request, { ok: false, stored: false, error: "Your booking request could not be saved. Please try again later." }, 500);
    }

    return jsonResponse(request, {
      ok: true,
      referenceId,
      stored: !record.test,
      receivedAt: record.receivedAt,
      message: "Thank you. Your booking request for Dr. Karine Megerdoomian has been logged."
    }, 200);
  } catch (err) {
    return jsonResponse(request, { ok: false, error: "Unable to process request." }, 500);
  }
}

async function handleContact(request, env) {
  const guard = guardApiRequest(request);
  if (guard) return guard;
  try {
    let body;
    try {
      body = await readJsonBody(request);
    } catch (err) {
      if (err instanceof BodyError) return jsonResponse(request, { ok: false, error: err.message }, err.status);
      throw err;
    }
    if (body.website && String(body.website).trim() !== "") {
      return jsonResponse(request, { ok: true, referenceId: "KM-MSG-FILTERED", message: "Message received." }, 200);
    }
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim();
    const inquiryType = String(body.inquiryType || "").trim();
    const message = String(body.message || "").trim();
    const consent = Boolean(body.consent);

    if (name.length < 2) {
      return jsonResponse(request, { ok: false, error: "Please provide your full name." }, 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse(request, { ok: false, error: "Please provide a valid email address." }, 400);
    }
    if (!inquiryType) {
      return jsonResponse(request, { ok: false, error: "Please select an inquiry type." }, 400);
    }
    if (message.length < 5) {
      return jsonResponse(request, { ok: false, error: "Please include a brief message." }, 400);
    }
    if (!consent) {
      return jsonResponse(request, { ok: false, error: "Please confirm the privacy acknowledgment." }, 400);
    }

    const { now, referenceId } = makeRef("KM-MSG");
    const record = {
      referenceId,
      receivedAt: now.toISOString(),
      name: name.slice(0, 120),
      email: email.slice(0, 160),
      affiliation: String(body.affiliation || "").trim().slice(0, 160),
      inquiryType: inquiryType.slice(0, 80),
      message: message.slice(0, 3000),
      test: Boolean(body._test),
    };

    const stored = await storeRecord(env, `contact:${referenceId}`, record);
    if (!stored) {
      return jsonResponse(request, { ok: false, stored: false, error: "Your message could not be saved. Please try again later." }, 500);
    }

    return jsonResponse(request, {
      ok: true,
      referenceId,
      stored: !record.test,
      receivedAt: record.receivedAt,
      message: "Thank you. Your message for Dr. Karine Megerdoomian has been logged."
    }, 200);
  } catch (err) {
    return jsonResponse(request, { ok: false, error: "Unable to process message." }, 500);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    let response;
    if (url.pathname === "/api/booking-request") {
      response = await handleBooking(request, env);
    } else if (url.pathname === "/api/contact") {
      response = await handleContact(request, env);
    } else {
      response = await env.ASSETS.fetch(request);
    }
    return withSecurityHeaders(response);
  }
};
