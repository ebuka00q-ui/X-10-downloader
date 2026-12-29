// lib/creator-security.js
//
// Shared server-side security helper for VIC-SOUND Creator Security.
// Imported by api/creator-security.js, api/creator-passkey.js,
// api/creator-reset.js.
//
// Never imported by browser code. Never returns secrets.
//
// Column names verified against the live schema:
//   creator_access:              user_id, email, enabled, created_at, updated_at
//   creator_security_events:     id, user_id, event_type, outcome, detail, created_at
//   creator_webauthn_challenges: id, user_id, challenge, purpose, expires_at, consumed_at, created_at

const { createClient } = require("@supabase/supabase-js");
const crypto = require("crypto");

const APPROVED_CREATOR_UID = "f05ebc04-793b-42fe-a07b-08568a9c2206";
const APPROVED_CREATOR_EMAIL = "ebuka00q@gmail.com";

let _adminClient = null;

function getAdminClient() {
  if (_adminClient) return _adminClient;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured");
  }
  _adminClient = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return _adminClient;
}

function sendError(res, status, code, message) {
  return res.status(status).json({ success: false, error: message, code: code });
}

function sendNotFound(res) {
  return res.status(404).json({ success: false, error: "Error: Not found." });
}

function extractBearer(req) {
  const h = req.headers && req.headers.authorization;
  if (typeof h !== "string") return null;
  const m = h.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : null;
}

async function requireCreator(req) {
  const token = extractBearer(req);
  if (!token) {
    return { ok: false, status: 401, code: "AUTH", message: "Authentication required." };
  }
  const admin = getAdminClient();
  let user = null;
  try {
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data || !data.user) {
      return { ok: false, status: 401, code: "AUTH", message: "Invalid or expired session." };
    }
    user = data.user;
  } catch (_) {
    return { ok: false, status: 401, code: "AUTH", message: "Invalid or expired session." };
  }
  if (user.id !== APPROVED_CREATOR_UID) {
    return { ok: false, status: 404, code: "NOT_FOUND", message: "Error: Not found." };
  }
  const email = (user.email || "").toLowerCase();
  const emailConfirmed = !!(user.email_confirmed_at || user.confirmed_at);
  if (email !== APPROVED_CREATOR_EMAIL.toLowerCase() || !emailConfirmed) {
    return { ok: false, status: 404, code: "NOT_FOUND", message: "Error: Not found." };
  }
  const { data: access, error: accessErr } = await admin
    .from("creator_access")
    .select("user_id, email, enabled")
    .eq("user_id", APPROVED_CREATOR_UID)
    .maybeSingle();
  if (accessErr || !access) {
    return { ok: false, status: 404, code: "NOT_FOUND", message: "Error: Not found." };
  }
  if (access.enabled !== true) {
    return { ok: false, status: 403, code: "DISABLED", message: "Creator access is disabled." };
  }
  return { ok: true, user: user, access: access };
}

function creatorPasswordOk(supplied) {
  const expected = process.env.CREATOR_ACCESS_PASSWORD;
  if (typeof expected !== "string" || expected.length < 12) return false;
  if (typeof supplied !== "string") return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function requireCreatorPassword(req, body) {
  const supplied = (body && body.creatorPassword) || req.headers["x-creator-password"] || null;
  if (!creatorPasswordOk(supplied)) {
    return { ok: false, status: 401, code: "PASSWORD", message: "Creator password is incorrect." };
  }
  return { ok: true };
}

async function logSecurityEvent(userId, eventType, outcome, detail) {
  try {
    const admin = getAdminClient();
    await admin.from("creator_security_events").insert({
      user_id: userId || null,
      event_type: eventType,
      outcome: outcome,
      detail: detail || {},
      created_at: new Date().toISOString(),
    });
  } catch (_) {}
}

const CHALLENGE_TTL_SECONDS = 300;

function newChallengeValue() {
  return crypto.randomBytes(32).toString("base64url");
}

async function createChallenge(userId, purpose) {
  if (!userId || typeof userId !== "string") throw new Error("userId required");
  if (typeof purpose !== "string" || !purpose) throw new Error("purpose required");
  const admin = getAdminClient();
  const challenge = newChallengeValue();
  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_SECONDS * 1000).toISOString();
  const { data, error } = await admin
    .from("creator_webauthn_challenges")
    .insert({
      user_id: userId,
      challenge: challenge,
      purpose: purpose,
      expires_at: expiresAt,
      created_at: new Date().toISOString(),
    })
    .select("id, challenge, expires_at")
    .single();
  if (error || !data) throw new Error("could not create challenge");
  return { id: data.id, challenge: data.challenge, expiresAt: data.expires_at };
}

async function consumeChallenge(userId, purpose, challengeValue) {
  if (!userId || !purpose || !challengeValue) return null;
  const admin = getAdminClient();
  const nowIso = new Date().toISOString();
  const { data: row, error } = await admin
    .from("creator_webauthn_challenges")
    .select("id, user_id, challenge, purpose, expires_at, consumed_at")
    .eq("user_id", userId)
    .eq("purpose", purpose)
    .eq("challenge", challengeValue)
    .is("consumed_at", null)
    .maybeSingle();
  if (error || !row) return null;
  const exp = new Date(row.expires_at).getTime();
  if (!isFinite(exp) || exp < Date.now()) return null;
  const { data: updated, error: updErr } = await admin
    .from("creator_webauthn_challenges")
    .update({ consumed_at: nowIso })
    .eq("id", row.id)
    .is("consumed_at", null)
    .select("id")
    .single();
  if (updErr || !updated) return null;
  return row;
}

const FRESH_PASSKEY_MAX_AGE_SECONDS = 300;

async function hasFreshPasskeyVerification(userId, purpose) {
  try {
    const admin = getAdminClient();
    const since = new Date(Date.now() - FRESH_PASSKEY_MAX_AGE_SECONDS * 1000).toISOString();
    const { data, error } = await admin
      .from("creator_security_events")
      .select("id, created_at, outcome, detail")
      .eq("user_id", userId)
      .eq("event_type", "passkey_authenticated")
      .eq("outcome", "PASS")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(20);
    if (error || !data) return false;
    for (const row of data) {
      const d = row.detail || {};
      if (d.purpose === purpose) return true;
    }
    return false;
  } catch (_) {
    return false;
  }
}

function readJsonBody(req) {
  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch (_) { body = {}; }
  }
  if (!body || typeof body !== "object") body = {};
  return body;
}

module.exports = {
  APPROVED_CREATOR_UID,
  APPROVED_CREATOR_EMAIL,
  getAdminClient,
  sendError,
  sendNotFound,
  extractBearer,
  requireCreator,
  creatorPasswordOk,
  requireCreatorPassword,
  logSecurityEvent,
  createChallenge,
  consumeChallenge,
  hasFreshPasskeyVerification,
  readJsonBody,
};
