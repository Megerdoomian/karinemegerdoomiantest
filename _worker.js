// Cloudflare Pages Advanced Mode Worker (_worker.js)
// Serves static assets via env.ASSETS and handles:
// - Public forms: POST /api/booking-request, POST /api/contact
// - Public live-hydration: GET /api/site-content, GET /api/media/:id
// - Locked-down self-service Admin API: /api/admin/* (PBKDF2 + HMAC-SHA256 HttpOnly cookie + Cloudflare Access)

const ALLOWED_ORIGINS = new Set([
  "https://karinemegerdoomiantest.doomshq.com",
  "https://karinemegerdoomiantest.pages.dev",
]);

const MAX_FORM_BYTES = 16 * 1024;
const MAX_ADMIN_JSON_BYTES = 512 * 1024;
const MAX_MEDIA_JSON_BYTES = 2.4 * 1024 * 1024; // ~1.5 MB binary encoded as base64 + metadata
const MAX_MEDIA_BYTES = Math.floor(1.5 * 1024 * 1024); // 1.5 MB max decoded image
const PBKDF2_ITERATIONS = 100000;
const SESSION_COOKIE_NAME = "km_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_SEC = 15 * 60; // 15 minutes
const AUDIT_MAX_ENTRIES = 100;

const ALLOWED_IMAGE_MIMES = new Set(["image/webp", "image/jpeg", "image/png"]);
const PUBLIC_CONTENT_KEYS = ["events", "works", "essays", "settings", "sections", "flags", "mediaOverrides"];

const SECURITY_HEADERS = {
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

// ==================== RESPONSE HELPERS ====================

function isAllowedOrigin(request, origin) {
  if (!origin) return true;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  try {
    const reqUrl = new URL(request.url);
    return origin === reqUrl.origin;
  } catch (_) {
    return false;
  }
}

function corsHeaders(request, methods = "POST, OPTIONS") {
  const origin = request.headers.get("origin");
  const headers = {
    "Access-Control-Allow-Methods": methods,
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  };
  if (origin && isAllowedOrigin(request, origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function jsonResponse(request, data, status = 200, extraHeaders = {}) {
  const headers = { ...corsHeaders(request), ...extraHeaders };
  return new Response(JSON.stringify(data), { status, headers });
}

function withSecurityHeaders(response, extraHeaders = {}) {
  const res = new Response(response.body, response);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.headers.set(k, v);
  for (const [k, v] of Object.entries(extraHeaders)) res.headers.set(k, v);
  return res;
}

function makeRef(prefix) {
  const now = new Date();
  const stamp = now.toISOString().slice(0, 10).replace(/-/g, "");
  const rand = randomHex(3).toUpperCase();
  return { now, referenceId: `${prefix}-${stamp}-${rand}` };
}

class BodyError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readJsonBody(request, maxBytes = MAX_FORM_BYTES) {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > maxBytes) throw new BodyError(413, "Request is too large.");
  if (!request.body) throw new BodyError(400, "Missing request body.");
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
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

// ==================== CRYPTO & SESSION HELPERS ====================

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function randomHex(byteLen) {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

function base64UrlEncode(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function constantTimeEqual(a, b) {
  const strA = String(a || "");
  const strB = String(b || "");
  if (strA.length !== strB.length) return false;
  let diff = 0;
  for (let i = 0; i < strA.length; i++) {
    diff |= strA.charCodeAt(i) ^ strB.charCodeAt(i);
  }
  return diff === 0;
}

async function hashPassword(password, saltHex, iterations = PBKDF2_ITERATIONS) {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: hexToBytes(saltHex),
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derived));
}

async function hmacSign(secretHex, dataStr) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    hexToBytes(secretHex),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(dataStr));
  return base64UrlEncode(new Uint8Array(sig));
}

function parseCookies(request) {
  const raw = request.headers.get("cookie") || "";
  const map = {};
  for (const part of raw.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    map[k] = v;
  }
  return map;
}

function buildSessionCookie(token, maxAge = SESSION_TTL_SECONDS) {
  return `${SESSION_COOKIE_NAME}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`;
}

function clearSessionCookie() {
  return `${SESSION_COOKIE_NAME}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`;
}

async function getOrCreateSessionSecret(kv) {
  let secret = await kv.get("admin:session_secret");
  if (!secret || secret.length < 64) {
    secret = randomHex(32);
    await kv.put("admin:session_secret", secret);
  }
  return secret;
}

async function issueSessionToken(kv, user) {
  const secret = await getOrCreateSessionSecret(kv);
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    email: user.email,
    name: user.name,
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SECONDS,
  };
  const encoded = base64UrlEncode(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await hmacSign(secret, encoded);
  return `${encoded}.${sig}`;
}

async function authenticateAdmin(request, env) {
  // 1. Cloudflare Access automatic zero-password authentication
  const cfEmail = (request.headers.get("cf-access-authenticated-user-email") || "").trim();
  if (cfEmail) {
    return { email: cfEmail, name: cfEmail, via: "cloudflare-access" };
  }

  // 2. Signed HttpOnly session cookie
  const kv = env && env.KARINE_BOOKING_REQUESTS;
  if (!kv) return null;
  const cookies = parseCookies(request);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token || !token.includes(".")) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;

  const secret = await kv.get("admin:session_secret");
  if (!secret) return null;
  const expectedSig = await hmacSign(secret, encoded);
  if (!constantTimeEqual(sig, expectedSig)) return null;

  try {
    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(encoded)));
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload || !payload.email || typeof payload.exp !== "number" || payload.exp < nowSec) {
      return null;
    }
    return { email: payload.email, name: payload.name || payload.email, via: "session" };
  } catch (_) {
    return null;
  }
}

async function appendAudit(kv, actor, action, target = "", details = "") {
  if (!kv) return;
  try {
    const existingRaw = await kv.get("admin:audit");
    const list = existingRaw ? JSON.parse(existingRaw) : [];
    const entry = {
      id: `aud-${Date.now()}-${randomHex(2)}`,
      at: new Date().toISOString(),
      actor: String(actor || "admin").slice(0, 120),
      action: String(action || "update").slice(0, 80),
      target: String(target || "").slice(0, 140),
      details: String(details || "").slice(0, 240),
    };
    const next = [entry, ...(Array.isArray(list) ? list : [])].slice(0, AUDIT_MAX_ENTRIES);
    await kv.put("admin:audit", JSON.stringify(next));
  } catch (_) {
    // Non-fatal audit write error
  }
}

function getClientIp(request) {
  return (
    request.headers.get("cf-connecting-ip") ||
    (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() ||
    "unknown"
  ).slice(0, 64);
}

async function checkRateLimit(kv, ip) {
  const key = `admin:ratelimit:${ip}`;
  const raw = await kv.get(key);
  if (!raw) return { blocked: false, count: 0 };
  try {
    const rec = JSON.parse(raw);
    if (rec.resetAt && Date.now() > rec.resetAt) return { blocked: false, count: 0 };
    return { blocked: rec.count >= RATE_LIMIT_MAX, count: rec.count || 0 };
  } catch (_) {
    return { blocked: false, count: 0 };
  }
}

async function recordFailedLogin(kv, ip) {
  const key = `admin:ratelimit:${ip}`;
  const cur = await checkRateLimit(kv, ip);
  const next = {
    count: cur.count + 1,
    resetAt: Date.now() + RATE_LIMIT_WINDOW_SEC * 1000,
  };
  await kv.put(key, JSON.stringify(next), { expirationTtl: RATE_LIMIT_WINDOW_SEC });
}

async function clearRateLimit(kv, ip) {
  try {
    await kv.delete(`admin:ratelimit:${ip}`);
  } catch (_) {}
}

// ==================== IMAGE VALIDATION ====================

function detectImageMime(bytes) {
  if (!bytes || bytes.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  // WEBP: "RIFF" .... "WEBP"
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

function decodeBase64ToBytes(b64) {
  const clean = String(b64 || "").replace(/^data:[^;]+;base64,/, "").replace(/\s+/g, "");
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// ==================== PUBLIC CONTENT SANITIZATION ====================

function parseEventDisplayDate(value) {
    const text = String(value || "").trim().toLowerCase()
      .replace(/^(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tue|wed|thu|fri|sat),?\s+/, "");
    let year, month, day;
    let m = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
    const monthRe = "(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)";
    if (m) {
      year = Number(m[1]); month = Number(m[2]); day = Number(m[3]);
    } else {
      m = text.match(new RegExp("^(\\d{1,2})(?:st|nd|rd|th)?\\s+" + monthRe + "\\.?,?\\s+(\\d{4})$"));
      if (m) {
        day = Number(m[1]); month = months.indexOf(m[2].slice(0, 3)) + 1; year = Number(m[3]);
      } else {
        m = text.match(new RegExp("^" + monthRe + "\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+)(\\d{4})$"));
        if (m) {
          month = months.indexOf(m[1].slice(0, 3)) + 1; day = Number(m[2]); year = Number(m[3]);
        }
      }
    }
    if (!year || !month || !day) return "";
    const d = new Date(Date.UTC(year, month - 1, day));
    if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return "";
    return String(year).padStart(4, "0") + "-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");
  }

  function reconcileLegacyEvent(ev) {
    if (!ev || typeof ev !== "object" || ev.dateVersion >= 2) return ev;
    const m = /^ev-(\d{13})$/.exec(String(ev.id || ""));
    if (!m) return ev;
    const displayed = parseEventDisplayDate(ev.dateDisplay);
    const defaultDate = new Date(Number(m[1])).toISOString().slice(0, 10);
    // Older forms prefilled today's date, while allowing a different date to be typed as the display date.
    if (displayed && displayed !== ev.date && ev.date === defaultDate) {
      return Object.assign({}, ev, { date: displayed, status: displayed >= new Date().toISOString().slice(0, 10) ? "upcoming" : "past" });
    }
    return ev;
  }

function pickPublicContent(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const key of PUBLIC_CONTENT_KEYS) {
    if (raw[key] !== undefined) out[key] = raw[key];
  }
  return out;
}

function normalizePublicEvents(content) {
  if (Array.isArray(content.events)) {
    return { ...content, events: content.events.map(reconcileLegacyEvent) };
  }
  return content;
}

async function getSavedContent(kv) {
  if (!kv) return {};
  const raw = await kv.get("site:content");
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (_) {
    return {};
  }
}

async function listAllKvKeys(kv, prefix) {
  const keys = [];
  let cursor = undefined;
  for (let page = 0; page < 10; page++) {
    const res = await kv.list({ prefix, cursor, limit: 500 });
    if (res && Array.isArray(res.keys)) {
      for (const k of res.keys) keys.push(k.name);
    }
    if (!res || res.list_complete || !res.cursor) break;
    cursor = res.cursor;
  }
  return keys;
}

// ==================== EXISTING PUBLIC FORMS ====================

function guardFormRequest(request) {
  const origin = request.headers.get("origin");
  if (origin && !isAllowedOrigin(request, origin)) {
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
  if (record.test) return true;
  if (!env || !env.KARINE_BOOKING_REQUESTS) return false;
  try {
    await env.KARINE_BOOKING_REQUESTS.put(key, JSON.stringify(record), { expirationTtl: 60 * 60 * 24 * 365 });
    return true;
  } catch (_) {
    return false;
  }
}

async function handleBooking(request, env) {
  const guard = guardFormRequest(request);
  if (guard) return guard;
  try {
    let body;
    try {
      body = await readJsonBody(request, MAX_FORM_BYTES);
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

    if (name.length < 2) return jsonResponse(request, { ok: false, error: "Please provide your full name." }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonResponse(request, { ok: false, error: "Please provide a valid email address." }, 400);
    if (!engagementType) return jsonResponse(request, { ok: false, error: "Please select an engagement type." }, 400);
    if (!consent) return jsonResponse(request, { ok: false, error: "Please confirm the privacy acknowledgment." }, 400);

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
  } catch (_) {
    return jsonResponse(request, { ok: false, error: "Unable to process request." }, 500);
  }
}

async function handleContact(request, env) {
  const guard = guardFormRequest(request);
  if (guard) return guard;
  try {
    let body;
    try {
      body = await readJsonBody(request, MAX_FORM_BYTES);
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

    if (name.length < 2) return jsonResponse(request, { ok: false, error: "Please provide your full name." }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonResponse(request, { ok: false, error: "Please provide a valid email address." }, 400);
    if (!inquiryType) return jsonResponse(request, { ok: false, error: "Please select an inquiry type." }, 400);
    if (message.length < 5) return jsonResponse(request, { ok: false, error: "Please include a brief message." }, 400);
    if (!consent) return jsonResponse(request, { ok: false, error: "Please confirm the privacy acknowledgment." }, 400);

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
  } catch (_) {
    return jsonResponse(request, { ok: false, error: "Unable to process message." }, 500);
  }
}

// ==================== PUBLIC SITE CONTENT & MEDIA ====================

async function handlePublicSiteContent(request, env) {
  if (request.method !== "GET") {
    return jsonResponse(request, { ok: false, error: "Method not allowed." }, 405);
  }
  const kv = env && env.KARINE_BOOKING_REQUESTS;
  const saved = await getSavedContent(kv);
  const publicContent = pickPublicContent(saved);
  const hasOverrides = Object.keys(publicContent).length > 0;
  return jsonResponse(
    request,
    {
      ok: true,
      hasOverrides,
      updatedAt: saved.updatedAt || null,
      content: normalizePublicEvents(publicContent),
    },
    200,
    { "Cache-Control": "no-store, max-age=0", "CDN-Cache-Control": "no-store", "Cloudflare-CDN-Cache-Control": "no-store" }
  );
}

async function handlePublicMedia(request, env, mediaId) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405 });
  }
  if (!/^[a-zA-Z0-9_-]{4,64}$/.test(mediaId)) {
    return new Response("Not Found", { status: 404 });
  }
  const kv = env && env.KARINE_BOOKING_REQUESTS;
  if (!kv) return new Response("Not Found", { status: 404 });

  const etag = `"${mediaId}"`;
  if (request.headers.get("if-none-match") === etag) {
    return new Response(null, {
      status: 304,
      headers: {
        "ETag": etag,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const [metaRaw, bin] = await Promise.all([
    kv.get(`media:meta:${mediaId}`),
    kv.get(`media:bin:${mediaId}`, { type: "arrayBuffer" }),
  ]);
  if (!metaRaw || !bin) return new Response("Not Found", { status: 404 });

  let mimeType = "application/octet-stream";
  try {
    const meta = JSON.parse(metaRaw);
    if (ALLOWED_IMAGE_MIMES.has(meta.mimeType)) mimeType = meta.mimeType;
  } catch (_) {}

  return new Response(request.method === "HEAD" ? null : bin, {
    status: 200,
    headers: {
      "Content-Type": mimeType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "ETag": etag,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

// ==================== ADMIN API ====================

async function handleAdminApi(request, env, url) {
  const kv = env && env.KARINE_BOOKING_REQUESTS;
  if (!kv) {
    return jsonResponse(request, { ok: false, error: "Storage binding unavailable." }, 503);
  }

  const subPath = url.pathname.slice("/api/admin".length);

  // Origin CSRF guard on mutating requests
  if (request.method !== "GET" && request.method !== "HEAD" && request.method !== "OPTIONS") {
    const origin = request.headers.get("origin");
    if (origin && !isAllowedOrigin(request, origin)) {
      return jsonResponse(request, { ok: false, error: "Origin not allowed." }, 403);
    }
  }

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(request, "GET, POST, PUT, PATCH, DELETE, OPTIONS") });
  }

  // --- 1. Auth Status (public) ---
  if (subPath === "/auth-status" && request.method === "GET") {
    const [authRaw, user] = await Promise.all([kv.get("admin:auth"), authenticateAdmin(request, env)]);
    return jsonResponse(request, {
      ok: true,
      initialized: Boolean(authRaw),
      authenticated: Boolean(user),
      user: user ? { email: user.email, name: user.name, via: user.via } : null,
    });
  }

  // --- 2. First-Time Owner Setup (permanently 403 once initialized) ---
  if (subPath === "/setup" && request.method === "POST") {
    const existing = await kv.get("admin:auth");
    if (existing) {
      return jsonResponse(request, { ok: false, error: "Admin account is already initialized." }, 403);
    }
    let body;
    try {
      body = await readJsonBody(request, MAX_FORM_BYTES);
    } catch (err) {
      if (err instanceof BodyError) return jsonResponse(request, { ok: false, error: err.message }, err.status);
      return jsonResponse(request, { ok: false, error: "Invalid request." }, 400);
    }

    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const confirmPassword = String(body.confirmPassword || "");

    if (name.length < 2) return jsonResponse(request, { ok: false, error: "Please enter your name." }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonResponse(request, { ok: false, error: "Please enter a valid email address." }, 400);
    if (password.length < 10) return jsonResponse(request, { ok: false, error: "Password must be at least 10 characters." }, 400);
    if (password !== confirmPassword) return jsonResponse(request, { ok: false, error: "Passwords do not match." }, 400);

    const salt = randomHex(16);
    const hash = await hashPassword(password, salt, PBKDF2_ITERATIONS);
    const now = new Date().toISOString();
    const authRecord = {
      email: email.slice(0, 160),
      name: name.slice(0, 120),
      salt,
      hash,
      iterations: PBKDF2_ITERATIONS,
      createdAt: now,
      updatedAt: now,
    };

    // Always generate a fresh 32-byte HMAC signing secret on setup
    await kv.put("admin:session_secret", randomHex(32));
    await kv.put("admin:auth", JSON.stringify(authRecord));

    const token = await issueSessionToken(kv, authRecord);
    await appendAudit(kv, authRecord.email, "admin.setup", "admin:auth", "Initial admin account created");

    return jsonResponse(
      request,
      {
        ok: true,
        user: { email: authRecord.email, name: authRecord.name, via: "session" },
      },
      200,
      { "Set-Cookie": buildSessionCookie(token) }
    );
  }

  // --- 3. Sign In ---
  if (subPath === "/login" && request.method === "POST") {
    const ip = getClientIp(request);
    const rl = await checkRateLimit(kv, ip);
    if (rl.blocked) {
      return jsonResponse(request, { ok: false, error: "Too many failed sign-in attempts. Please wait 15 minutes and try again." }, 429);
    }

    const authRaw = await kv.get("admin:auth");
    if (!authRaw) {
      return jsonResponse(request, { ok: false, error: "Admin account has not been set up yet." }, 400);
    }

    let body;
    try {
      body = await readJsonBody(request, MAX_FORM_BYTES);
    } catch (err) {
      if (err instanceof BodyError) return jsonResponse(request, { ok: false, error: err.message }, err.status);
      return jsonResponse(request, { ok: false, error: "Invalid request." }, 400);
    }

    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const auth = JSON.parse(authRaw);

    const candidateHash = await hashPassword(password, auth.salt, auth.iterations || PBKDF2_ITERATIONS);
    const emailMatches = constantTimeEqual(email, String(auth.email || "").toLowerCase());
    const hashMatches = constantTimeEqual(candidateHash, auth.hash);

    if (!emailMatches || !hashMatches) {
      await recordFailedLogin(kv, ip);
      await appendAudit(kv, email || "unknown", "admin.login_failed", ip, "Invalid credentials");
      return jsonResponse(request, { ok: false, error: "Invalid email or password." }, 401);
    }

    await clearRateLimit(kv, ip);
    const token = await issueSessionToken(kv, auth);
    await appendAudit(kv, auth.email, "admin.login", ip, "Signed in");

    return jsonResponse(
      request,
      { ok: true, user: { email: auth.email, name: auth.name, via: "session" } },
      200,
      { "Set-Cookie": buildSessionCookie(token) }
    );
  }

  // --- 4. Sign Out ---
  if (subPath === "/logout" && request.method === "POST") {
    const user = await authenticateAdmin(request, env);
    if (user) await appendAudit(kv, user.email, "admin.logout", "session", "Signed out");
    return jsonResponse(request, { ok: true }, 200, { "Set-Cookie": clearSessionCookie() });
  }

  // ==================== AUTH GATE FOR ALL REMAINING /api/admin/* ====================
  const user = await authenticateAdmin(request, env);
  if (!user) {
    return jsonResponse(request, { ok: false, error: "Authentication required." }, 401);
  }

  // --- 5. Sign Out All Devices ---
  if (subPath === "/logout-all" && request.method === "POST") {
    await kv.put("admin:session_secret", randomHex(32));
    await appendAudit(kv, user.email, "admin.logout_all", "admin:session_secret", "Rotated session signing key");
    return jsonResponse(request, { ok: true }, 200, { "Set-Cookie": clearSessionCookie() });
  }

  // --- 6. Change Password ---
  if (subPath === "/change-password" && request.method === "POST") {
    const authRaw = await kv.get("admin:auth");
    if (!authRaw) {
      return jsonResponse(request, { ok: false, error: "Password auth is not initialized." }, 400);
    }
    let body;
    try {
      body = await readJsonBody(request, MAX_FORM_BYTES);
    } catch (err) {
      if (err instanceof BodyError) return jsonResponse(request, { ok: false, error: err.message }, err.status);
      return jsonResponse(request, { ok: false, error: "Invalid request." }, 400);
    }

    const currentPassword = String(body.currentPassword || "");
    const newPassword = String(body.newPassword || "");
    const confirmPassword = String(body.confirmPassword || "");
    if (newPassword.length < 10) return jsonResponse(request, { ok: false, error: "New password must be at least 10 characters." }, 400);
    if (newPassword !== confirmPassword) return jsonResponse(request, { ok: false, error: "New passwords do not match." }, 400);

    const auth = JSON.parse(authRaw);
    const currentHash = await hashPassword(currentPassword, auth.salt, auth.iterations || PBKDF2_ITERATIONS);
    if (!constantTimeEqual(currentHash, auth.hash)) {
      return jsonResponse(request, { ok: false, error: "Current password is incorrect." }, 400);
    }

    const newSalt = randomHex(16);
    const newHash = await hashPassword(newPassword, newSalt, PBKDF2_ITERATIONS);
    const updated = {
      ...auth,
      salt: newSalt,
      hash: newHash,
      iterations: PBKDF2_ITERATIONS,
      updatedAt: new Date().toISOString(),
    };
    await kv.put("admin:auth", JSON.stringify(updated));
    await kv.put("admin:session_secret", randomHex(32));
    const token = await issueSessionToken(kv, updated);
    await appendAudit(kv, user.email, "admin.change_password", "admin:auth", "Password updated and sessions rotated");

    return jsonResponse(request, { ok: true }, 200, { "Set-Cookie": buildSessionCookie(token) });
  }

  // --- 7. Overview ---
  if (subPath === "/overview" && request.method === "GET") {
    const [saved, bookingKeys, contactKeys, mediaKeys, auditRaw] = await Promise.all([
      getSavedContent(kv),
      listAllKvKeys(kv, "booking:"),
      listAllKvKeys(kv, "contact:"),
      listAllKvKeys(kv, "media:meta:"),
      kv.get("admin:audit"),
    ]);

    const inboxKeys = [...bookingKeys, ...contactKeys];
    let unreadInboxCount = 0;
    if (inboxKeys.length > 0) {
      const metas = await Promise.all(inboxKeys.map((k) => kv.get(`inbox:meta:${k}`)));
      for (const m of metas) {
        if (!m) {
          unreadInboxCount++;
        } else {
          try {
            const parsed = JSON.parse(m);
            if (!parsed.status || parsed.status === "unread") unreadInboxCount++;
          } catch (_) {
            unreadInboxCount++;
          }
        }
      }
    }

    let recentAudit = [];
    try {
      recentAudit = (auditRaw ? JSON.parse(auditRaw) : []).slice(0, 5);
    } catch (_) {}

    return jsonResponse(request, {
      ok: true,
      user: { email: user.email, name: user.name, via: user.via },
      updatedAt: saved.updatedAt || null,
      updatedBy: saved.updatedBy || null,
      hasOverrides: Object.keys(pickPublicContent(saved)).length > 0,
      counts: {
        totalInbox: inboxKeys.length,
        unreadInbox: unreadInboxCount,
        media: mediaKeys.length,
      },
      recentAudit,
    });
  }

  // --- 8. Content GET / PUT ---
  if (subPath === "/content" && request.method === "GET") {
    const saved = await getSavedContent(kv);
    return jsonResponse(request, {
      ok: true,
      updatedAt: saved.updatedAt || null,
      updatedBy: saved.updatedBy || null,
      content: normalizePublicEvents(pickPublicContent(saved)),
    });
  }

  if (subPath === "/content" && request.method === "PUT") {
    let body;
    try {
      body = await readJsonBody(request, MAX_ADMIN_JSON_BYTES);
    } catch (err) {
      if (err instanceof BodyError) return jsonResponse(request, { ok: false, error: err.message }, err.status);
      return jsonResponse(request, { ok: false, error: "Invalid request." }, 400);
    }

    const patch = pickPublicContent(body.content || body);
    const touchedKeys = Object.keys(patch);
    if (touchedKeys.length === 0) {
      return jsonResponse(request, { ok: false, error: "No valid content fields provided." }, 400);
    }

    const saved = await getSavedContent(kv);
    const next = {
      ...saved,
      ...patch,
      updatedAt: new Date().toISOString(),
      updatedBy: user.email,
    };
    await kv.put("site:content", JSON.stringify(next));

    const auditAction = String(body.auditAction || `content.update`).slice(0, 80);
    const auditTarget = String(body.auditTarget || touchedKeys.join(", ")).slice(0, 140);
    await appendAudit(kv, user.email, auditAction, auditTarget, `Saved ${touchedKeys.join(", ")}`);

    return jsonResponse(request, {
      ok: true,
      updatedAt: next.updatedAt,
      updatedBy: next.updatedBy,
      content: pickPublicContent(next),
    });
  }

  // --- 9. Reset to Baseline ---
  if (subPath === "/reset" && request.method === "POST") {
    let body;
    try {
      body = await readJsonBody(request, MAX_FORM_BYTES);
    } catch (err) {
      if (err instanceof BodyError) return jsonResponse(request, { ok: false, error: err.message }, err.status);
      return jsonResponse(request, { ok: false, error: "Invalid request." }, 400);
    }

    const scope = String(body.scope || "");
    if (scope === "all") {
      await kv.delete("site:content");
      await appendAudit(kv, user.email, "content.reset_all", "site:content", "Reset all content to original baseline");
      return jsonResponse(request, { ok: true, scope: "all", content: {} });
    }

    if (!PUBLIC_CONTENT_KEYS.includes(scope)) {
      return jsonResponse(request, { ok: false, error: "Invalid reset scope." }, 400);
    }

    const saved = await getSavedContent(kv);
    delete saved[scope];
    saved.updatedAt = new Date().toISOString();
    saved.updatedBy = user.email;
    await kv.put("site:content", JSON.stringify(saved));
    await appendAudit(kv, user.email, "content.reset_section", scope, `Reset ${scope} to original baseline`);

    return jsonResponse(request, { ok: true, scope, content: pickPublicContent(saved) });
  }

  // --- 10. Media Library ---
  if (subPath === "/media" && request.method === "GET") {
    const keys = await listAllKvKeys(kv, "media:meta:");
    const raws = await Promise.all(keys.map((k) => kv.get(k)));
    const items = [];
    for (const r of raws) {
      if (!r) continue;
      try {
        const m = JSON.parse(r);
        items.push({ ...m, url: `/api/media/${m.id}` });
      } catch (_) {}
    }
    items.sort((a, b) => String(b.uploadedAt || "").localeCompare(String(a.uploadedAt || "")));
    return jsonResponse(request, { ok: true, items });
  }

  if (subPath === "/media" && request.method === "POST") {
    let body;
    try {
      body = await readJsonBody(request, MAX_MEDIA_JSON_BYTES);
    } catch (err) {
      if (err instanceof BodyError) return jsonResponse(request, { ok: false, error: err.message }, err.status);
      return jsonResponse(request, { ok: false, error: "Invalid upload payload." }, 400);
    }

    const declaredMime = String(body.mimeType || "").toLowerCase();
    if (!ALLOWED_IMAGE_MIMES.has(declaredMime)) {
      return jsonResponse(request, { ok: false, error: "Only WebP, JPEG, and PNG images are allowed." }, 400);
    }

    let bytes;
    try {
      bytes = decodeBase64ToBytes(body.dataBase64);
    } catch (_) {
      return jsonResponse(request, { ok: false, error: "Invalid base64 image data." }, 400);
    }
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_MEDIA_BYTES) {
      return jsonResponse(request, { ok: false, error: "Image must be between 1 byte and 1.5 MB." }, 413);
    }

    const detectedMime = detectImageMime(bytes);
    if (!detectedMime || !ALLOWED_IMAGE_MIMES.has(detectedMime)) {
      return jsonResponse(request, { ok: false, error: "Uploaded file is not a valid WebP, JPEG, or PNG image." }, 400);
    }

    const id = `img-${Date.now()}-${randomHex(4)}`;
    const filename = String(body.filename || "upload").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
    const meta = {
      id,
      filename,
      mimeType: detectedMime,
      size: bytes.byteLength,
      alt: String(body.alt || "").trim().slice(0, 180),
      usage: String(body.usage || "library").trim().slice(0, 40),
      uploadedAt: new Date().toISOString(),
      uploadedBy: user.email,
    };

    await Promise.all([
      kv.put(`media:bin:${id}`, bytes.buffer),
      kv.put(`media:meta:${id}`, JSON.stringify(meta)),
    ]);

    await appendAudit(kv, user.email, "media.upload", id, `${filename} (${Math.round(bytes.byteLength / 1024)} KB, ${detectedMime})`);

    return jsonResponse(request, {
      ok: true,
      media: { ...meta, url: `/api/media/${id}` },
    });
  }

  if (subPath.startsWith("/media/") && request.method === "DELETE") {
    const mediaId = decodeURIComponent(subPath.slice("/media/".length));
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(mediaId)) {
      return jsonResponse(request, { ok: false, error: "Invalid media ID." }, 400);
    }
    await Promise.all([
      kv.delete(`media:bin:${mediaId}`),
      kv.delete(`media:meta:${mediaId}`),
    ]);

    // If this image was active as heroPortrait, clear the override cleanly
    const saved = await getSavedContent(kv);
    if (saved.mediaOverrides && saved.mediaOverrides.heroPortrait === `/api/media/${mediaId}`) {
      saved.mediaOverrides.heroPortrait = null;
      saved.updatedAt = new Date().toISOString();
      saved.updatedBy = user.email;
      await kv.put("site:content", JSON.stringify(saved));
    }

    await appendAudit(kv, user.email, "media.delete", mediaId, "Deleted uploaded media");
    return jsonResponse(request, { ok: true, id: mediaId });
  }

  // --- 11. Contact & Booking Inbox ---
  if (subPath === "/inbox" && request.method === "GET") {
    const [bookingKeys, contactKeys] = await Promise.all([
      listAllKvKeys(kv, "booking:"),
      listAllKvKeys(kv, "contact:"),
    ]);
    const allKeys = [...bookingKeys, ...contactKeys];
    const items = await Promise.all(
      allKeys.map(async (key) => {
        const [raw, metaRaw] = await Promise.all([kv.get(key), kv.get(`inbox:meta:${key}`)]);
        if (!raw) return null;
        try {
          const rec = JSON.parse(raw);
          let meta = { status: "unread", note: "" };
          if (metaRaw) {
            try { meta = { ...meta, ...JSON.parse(metaRaw) }; } catch (_) {}
          }
          return {
            key,
            kind: key.startsWith("booking:") ? "booking" : "contact",
            ...rec,
            status: meta.status || "unread",
            note: meta.note || "",
            metaUpdatedAt: meta.updatedAt || null,
          };
        } catch (_) {
          return null;
        }
      })
    );
    const clean = items
      .filter(Boolean)
      .sort((a, b) => String(b.receivedAt || "").localeCompare(String(a.receivedAt || "")));
    return jsonResponse(request, { ok: true, items: clean });
  }

  if (subPath.startsWith("/inbox/") && (request.method === "PATCH" || request.method === "DELETE")) {
    const key = decodeURIComponent(subPath.slice("/inbox/".length));
    if (!key.startsWith("booking:") && !key.startsWith("contact:")) {
      return jsonResponse(request, { ok: false, error: "Invalid inbox item key." }, 400);
    }

    if (request.method === "DELETE") {
      await Promise.all([kv.delete(key), kv.delete(`inbox:meta:${key}`)]);
      await appendAudit(kv, user.email, "inbox.delete", key, "Deleted inbox submission");
      return jsonResponse(request, { ok: true, key });
    }

    let body;
    try {
      body = await readJsonBody(request, MAX_FORM_BYTES);
    } catch (err) {
      if (err instanceof BodyError) return jsonResponse(request, { ok: false, error: err.message }, err.status);
      return jsonResponse(request, { ok: false, error: "Invalid request." }, 400);
    }

    const allowedStatuses = new Set(["unread", "replied", "archived"]);
    const existingMetaRaw = await kv.get(`inbox:meta:${key}`);
    const existingMeta = existingMetaRaw ? JSON.parse(existingMetaRaw) : { status: "unread", note: "" };

    const nextStatus = body.status !== undefined ? String(body.status) : existingMeta.status;
    if (!allowedStatuses.has(nextStatus)) {
      return jsonResponse(request, { ok: false, error: "Invalid status." }, 400);
    }
    const nextMeta = {
      status: nextStatus,
      note: body.note !== undefined ? String(body.note).slice(0, 2000) : (existingMeta.note || ""),
      updatedAt: new Date().toISOString(),
      updatedBy: user.email,
    };
    await kv.put(`inbox:meta:${key}`, JSON.stringify(nextMeta));
    await appendAudit(kv, user.email, "inbox.update", key, `status=${nextMeta.status}`);
    return jsonResponse(request, { ok: true, key, meta: nextMeta });
  }

  // --- 12. Audit Log ---
  if (subPath === "/audit" && request.method === "GET") {
    const raw = await kv.get("admin:audit");
    let entries = [];
    try { entries = raw ? JSON.parse(raw) : []; } catch (_) {}
    return jsonResponse(request, { ok: true, entries });
  }

  // --- 13. Backup & Restore ---
  if (subPath === "/backup" && request.method === "GET") {
    const [saved, mediaKeys] = await Promise.all([
      getSavedContent(kv),
      listAllKvKeys(kv, "media:meta:"),
    ]);
    const mediaMeta = [];
    for (const k of mediaKeys) {
      const r = await kv.get(k);
      if (r) { try { mediaMeta.push(JSON.parse(r)); } catch (_) {} }
    }
    await appendAudit(kv, user.email, "backup.export", "site:content", "Exported JSON backup");
    return jsonResponse(request, {
      ok: true,
      backup: {
        version: 1,
        exportedAt: new Date().toISOString(),
        exportedBy: user.email,
        content: pickPublicContent(saved),
        mediaMeta,
      },
    });
  }

  if (subPath === "/restore" && request.method === "POST") {
    let body;
    try {
      body = await readJsonBody(request, MAX_ADMIN_JSON_BYTES);
    } catch (err) {
      if (err instanceof BodyError) return jsonResponse(request, { ok: false, error: err.message }, err.status);
      return jsonResponse(request, { ok: false, error: "Invalid backup JSON." }, 400);
    }

    const rawContent = body.backup && body.backup.content ? body.backup.content : (body.content || body);
    const restored = pickPublicContent(rawContent);
    if (Object.keys(restored).length === 0) {
      return jsonResponse(request, { ok: false, error: "Backup file contains no recognized site content." }, 400);
    }

    const next = {
      ...restored,
      updatedAt: new Date().toISOString(),
      updatedBy: user.email,
    };
    await kv.put("site:content", JSON.stringify(next));
    await appendAudit(kv, user.email, "backup.restore", "site:content", `Restored ${Object.keys(restored).join(", ")}`);

    return jsonResponse(request, {
      ok: true,
      updatedAt: next.updatedAt,
      content: pickPublicContent(next),
    });
  }

  return jsonResponse(request, { ok: false, error: "Admin endpoint not found." }, 404);
}


// ==================== PREVIEW FEEDBACK & APPROVAL WEBHOOK ====================

function pfbClean(val, maxLen) {
  if (typeof val !== "string") return "";
  return val.replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, maxLen);
}

function pfbCleanArray(arr, maxItems, maxLen) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const item of arr) {
    if (out.length >= maxItems) break;
    const s = pfbClean(item, maxLen);
    if (s) out.push(s);
  }
  return out;
}

function pfbCleanPalette(pal) {
  if (!pal || typeof pal !== "object" || Array.isArray(pal)) return null;
  const name = pfbClean(pal.name, 120);
  const colors = Array.isArray(pal.colors)
    ? pal.colors
        .map((c) => pfbClean(c, 16))
        .filter((c) => /^#[0-9a-fA-F]{3,8}$/.test(c))
        .slice(0, 6)
    : [];
  if (!name && colors.length === 0) return null;
  return { name, colors };
}

async function signPreviewWebhook(secret, ts, rawBody) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${ts}.${rawBody}`)
  );
  return [...new Uint8Array(sigBuf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function handlePreviewFeedback(request, env) {
  const method = request.method.toUpperCase();
  if (method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(request, "POST, OPTIONS") });
  }
  if (method !== "POST") {
    return jsonResponse(request, { ok: false, error: "Method not allowed." }, 405);
  }
  const origin = request.headers.get("origin");
  if (origin && !isAllowedOrigin(request, origin)) {
    return jsonResponse(request, { ok: false, error: "Origin not permitted." }, 403);
  }

  let body;
  try {
    body = await readJsonBody(request, MAX_FORM_BYTES);
  } catch (err) {
    const status = err instanceof BodyError ? err.status : 400;
    return jsonResponse(request, { ok: false, error: err.message || "Invalid JSON payload." }, status);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonResponse(request, { ok: false, error: "Expected a JSON object." }, 400);
  }

  const eventType = pfbClean(body.eventType, 20).toLowerCase();
  if (eventType !== "feedback" && eventType !== "approval") {
    return jsonResponse(request, { ok: false, error: "eventType must be 'feedback' or 'approval'." }, 400);
  }

  const isDryRun = Boolean(body.dryRun || body.testPing);
  const { now, referenceId: id } = makeRef("KM-PFB");
  const name = pfbClean(body.name, 120);
  const email = pfbClean(body.email, 180);
  const pageUrl = pfbClean(body.pageUrl, 500) || "https://karinemegerdoomiantest.doomshq.com";

  const webhookPayload = {
    id,
    eventType,
    siteKey: "karinemegerdoomiantest",
    siteName: "Dr. Karine Megerdoomian",
    previewUrl: "https://karinemegerdoomiantest.doomshq.com",
    pageUrl,
    previewMode: "family",
    submittedAt: now.toISOString(),
    dryRun: isDryRun,
    testPing: Boolean(body.testPing),
    reviewer: { name, email },
    feedback:
      eventType === "feedback"
        ? {
            likes: pfbCleanArray(body.likes, 20, 500),
            dislikes: pfbCleanArray(body.dislikes, 20, 500),
            featuresToAdd: pfbClean(body.featuresToAdd, 2000),
            featuresToRemove: pfbClean(body.featuresToRemove, 2000),
            navToAdd: pfbClean(body.navToAdd, 600),
            navToRemove: pfbClean(body.navToRemove, 600),
            colorPalette: pfbCleanPalette(body.colorPalette),
            additionalComments: pfbClean(body.additionalComments, 2500),
          }
        : null,
    approval:
      eventType === "approval"
        ? {
            note: pfbClean(body.note, 1500),
          }
        : null,
  };

  const kv = env && env.KARINE_BOOKING_REQUESTS;
  if (!isDryRun && kv) {
    await kv.put(`preview-feedback:${id}`, JSON.stringify(webhookPayload), {
      expirationTtl: 60 * 60 * 24 * 365,
    });
  }

  let webhookDelivered = false;
  let webhookStatus = 0;
  const webhookUrl = env && env.PREVIEW_FEEDBACK_WEBHOOK_URL;
  const webhookSecret = env && env.PREVIEW_FEEDBACK_WEBHOOK_SECRET;

  if (webhookUrl && webhookSecret) {
    const ts = Math.floor(Date.now() / 1000);
    const rawBody = JSON.stringify(webhookPayload);
    const sigHex = await signPreviewWebhook(webhookSecret, ts, rawBody);
    try {
      const wRes = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Preview-Signature": `t=${ts},v1=${sigHex}`,
        },
        body: rawBody,
      });
      webhookStatus = wRes.status;
      webhookDelivered = wRes.ok;
    } catch (_) {
      webhookStatus = 0;
      webhookDelivered = false;
    }
  }

  return jsonResponse(
    request,
    {
      ok: true,
      id,
      eventType,
      dryRun: isDryRun,
      webhookDelivered,
      webhookStatus,
    },
    200,
    { "Cache-Control": "no-store" }
  );
}

// ==================== MAIN ROUTER ====================

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    let response;
    let extraHeaders = {};

    if (url.pathname === "/api/preview-feedback") {
      response = await handlePreviewFeedback(request, env);
    } else if (url.pathname === "/api/booking-request") {
      response = await handleBooking(request, env);
    } else if (url.pathname === "/api/contact") {
      response = await handleContact(request, env);
    } else if (url.pathname === "/api/site-content") {
      response = await handlePublicSiteContent(request, env);
    } else if (url.pathname.startsWith("/api/media/")) {
      const mediaId = decodeURIComponent(url.pathname.slice("/api/media/".length));
      response = await handlePublicMedia(request, env, mediaId);
    } else if (url.pathname.startsWith("/api/admin/")) {
      response = await handleAdminApi(request, env, url);
    } else if (url.pathname === "/admin" || url.pathname === "/admin/") {
      const adminReq = url.pathname === "/admin"
        ? new Request(new URL("/admin/", url.origin), request)
        : request;
      response = await env.ASSETS.fetch(adminReq);
      extraHeaders = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };
    } else {
      response = await env.ASSETS.fetch(request);
      if (url.pathname.startsWith("/admin/")) {
        extraHeaders = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };
      }
    }

    return withSecurityHeaders(response, extraHeaders);
  }
};
