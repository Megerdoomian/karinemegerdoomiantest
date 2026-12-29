// Cloudflare Pages Function: POST /api/booking-request
// Validates executive speaking/advisory booking requests and persists to KV (KARINE_BOOKING_REQUESTS) when bound.

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json; charset=utf-8",
};

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost(context) {
  try {
    const contentType = context.request.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      return new Response(
        JSON.stringify({ ok: false, error: "Expected application/json payload." }),
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const body = await context.request.json();

    // Honeypot anti-spam check
    if (body.website && String(body.website).trim() !== "") {
      return new Response(
        JSON.stringify({ ok: true, referenceId: "KM-FILTERED", message: "Request received." }),
        { status: 200, headers: CORS_HEADERS }
      );
    }

    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim();
    const organization = String(body.organization || "").trim();
    const engagementType = String(body.engagementType || "").trim();
    const targetDate = String(body.targetDate || "").trim();
    const format = String(body.format || "").trim();
    const budget = String(body.budget || "").trim();
    const notes = String(body.notes || "").trim();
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
      return new Response(JSON.stringify({ ok: false, error: "Please confirm the privacy acknowledgment to submit." }), { status: 400, headers: CORS_HEADERS });
    }

    const now = new Date();
    const stamp = now.toISOString().slice(0, 10).replace(/-/g, "");
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    const referenceId = `KM-${stamp}-${rand}`;

    const record = {
      referenceId,
      receivedAt: now.toISOString(),
      name: name.slice(0, 120),
      email: email.slice(0, 160),
      organization: organization.slice(0, 160),
      engagementType: engagementType.slice(0, 80),
      targetDate: targetDate.slice(0, 40),
      format: format.slice(0, 60),
      budget: budget.slice(0, 60),
      notes: notes.slice(0, 2000),
      test: Boolean(body._test),
    };

    let stored = false;
    if (context.env && context.env.KARINE_BOOKING_REQUESTS && !record.test) {
      await context.env.KARINE_BOOKING_REQUESTS.put(
        `booking:${referenceId}`,
        JSON.stringify(record),
        { expirationTtl: 60 * 60 * 24 * 365 }
      );
      stored = true;
    }

    return new Response(
      JSON.stringify({
        ok: true,
        referenceId,
        stored,
        receivedAt: record.receivedAt,
        message: "Thank you. Your booking request for Dr. Karine Megerdoomian has been logged.",
      }),
      { status: 200, headers: CORS_HEADERS }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: "Unable to process request. Please try again." }),
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
