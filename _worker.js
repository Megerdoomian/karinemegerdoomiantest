// Cloudflare Pages Advanced Mode Worker (_worker.js)
// Serves static assets via env.ASSETS and handles POST /api/booking-request and POST /api/contact with KV storage.

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json; charset=utf-8",
};

function makeRef(prefix) {
  const now = new Date();
  const stamp = now.toISOString().slice(0, 10).replace(/-/g, "");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return { now, referenceId: `${prefix}-${stamp}-${rand}` };
}

async function handleBooking(request, env) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed." }), { status: 405, headers: CORS_HEADERS });
  }
  try {
    const ct = request.headers.get("content-type") || "";
    if (!ct.includes("application/json")) {
      return new Response(JSON.stringify({ ok: false, error: "Expected application/json." }), { status: 400, headers: CORS_HEADERS });
    }
    const body = await request.json();
    if (body.website && String(body.website).trim() !== "") {
      return new Response(JSON.stringify({ ok: true, referenceId: "KM-FILTERED", message: "Request received." }), { status: 200, headers: CORS_HEADERS });
    }
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim();
    const engagementType = String(body.engagementType || "").trim();
    const consent = Boolean(body.consent);

    if (name.length < 2) {
      return new Response(JSON.stringify({ ok: false, error: "Please provide your full name." }), { status: 400, headers: CORS_HEADERS });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return new Response(JSON.stringify({ ok: false, error: "Please provide a valid email address." }), { status: 400, headers: CORS_HEADERS });
    }
    if (!engagementType) {
      return new Response(JSON.stringify({ ok: false, error: "Please select an engagement type." }), { status: 400, headers: CORS_HEADERS });
    }
    if (!consent) {
      return new Response(JSON.stringify({ ok: false, error: "Please confirm the privacy acknowledgment." }), { status: 400, headers: CORS_HEADERS });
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

    let stored = false;
    if (env && env.KARINE_BOOKING_REQUESTS && !record.test) {
      await env.KARINE_BOOKING_REQUESTS.put(
        `booking:${referenceId}`,
        JSON.stringify(record),
        { expirationTtl: 60 * 60 * 24 * 365 }
      );
      stored = true;
    }

    return new Response(JSON.stringify({
      ok: true,
      referenceId,
      stored,
      receivedAt: record.receivedAt,
      message: "Thank you. Your booking request for Dr. Karine Megerdoomian has been logged."
    }), { status: 200, headers: CORS_HEADERS });
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: "Unable to process request." }), { status: 500, headers: CORS_HEADERS });
  }
}

async function handleContact(request, env) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed." }), { status: 405, headers: CORS_HEADERS });
  }
  try {
    const ct = request.headers.get("content-type") || "";
    if (!ct.includes("application/json")) {
      return new Response(JSON.stringify({ ok: false, error: "Expected application/json." }), { status: 400, headers: CORS_HEADERS });
    }
    const body = await request.json();
    if (body.website && String(body.website).trim() !== "") {
      return new Response(JSON.stringify({ ok: true, referenceId: "KM-MSG-FILTERED", message: "Message received." }), { status: 200, headers: CORS_HEADERS });
    }
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim();
    const inquiryType = String(body.inquiryType || "").trim();
    const message = String(body.message || "").trim();
    const consent = Boolean(body.consent);

    if (name.length < 2) {
      return new Response(JSON.stringify({ ok: false, error: "Please provide your full name." }), { status: 400, headers: CORS_HEADERS });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return new Response(JSON.stringify({ ok: false, error: "Please provide a valid email address." }), { status: 400, headers: CORS_HEADERS });
    }
    if (!inquiryType) {
      return new Response(JSON.stringify({ ok: false, error: "Please select an inquiry type." }), { status: 400, headers: CORS_HEADERS });
    }
    if (message.length < 5) {
      return new Response(JSON.stringify({ ok: false, error: "Please include a brief message." }), { status: 400, headers: CORS_HEADERS });
    }
    if (!consent) {
      return new Response(JSON.stringify({ ok: false, error: "Please confirm the privacy acknowledgment." }), { status: 400, headers: CORS_HEADERS });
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

    let stored = false;
    if (env && env.KARINE_BOOKING_REQUESTS && !record.test) {
      await env.KARINE_BOOKING_REQUESTS.put(
        `contact:${referenceId}`,
        JSON.stringify(record),
        { expirationTtl: 60 * 60 * 24 * 365 }
      );
      stored = true;
    }

    return new Response(JSON.stringify({
      ok: true,
      referenceId,
      stored,
      receivedAt: record.receivedAt,
      message: "Thank you. Your message for Dr. Karine Megerdoomian has been logged."
    }), { status: 200, headers: CORS_HEADERS });
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: "Unable to process message." }), { status: 500, headers: CORS_HEADERS });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/booking-request") {
      return handleBooking(request, env);
    }
    if (url.pathname === "/api/contact") {
      return handleContact(request, env);
    }
    return env.ASSETS.fetch(request);
  }
};
