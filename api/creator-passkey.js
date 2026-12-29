// api/creator-passkey.js
//
// WebAuthn passkey registration and authentication for the approved Creator.
//
// Actions:
//   registration-options
//   registration-verify
//   authentication-options
//   authentication-verify
//
// Only the approved Creator (from lib/creator-security.js) may use this
// endpoint. Registration additionally requires the Creator password.
// Authentication writes a creator_security_events row with
// event_type="passkey_authenticated", outcome="PASS", detail={ purpose }.
// The reset endpoint requires a fresh event like this for purpose="test_reset".

const {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} = require("@simplewebauthn/server");

const {
  getAdminClient,
  sendError,
  requireCreator,
  requireCreatorPassword,
  logSecurityEvent,
  createChallenge,
  consumeChallenge,
  readJsonBody,
} = require("../lib/creator-security");

const RP_ID = process.env.WEBAUTHN_RP_ID || null;
const RP_ORIGIN = process.env.WEBAUTHN_ORIGIN || null;

const ALLOWED_AUTH_PURPOSES = [
  "authenticate",
  "publish",
  "delete",
  "restore",
  "permanent_delete",
  "test_reset",
];

const CREDENTIALS_TABLE = "creator_passkeys";
const CHALLENGE_TABLE = "creator_webauthn_challenges";

// ---------- helpers ----------

function rpConfigOk() {
  return typeof RP_ID === "string" && RP_ID.length > 0 &&
         typeof RP_ORIGIN === "string" && RP_ORIGIN.length > 0;
}

// Convert transports from DB (array or JSON string) to array.
function normalizeTransports(t) {
  if (Array.isArray(t)) return t;
  if (typeof t === "string") {
    try { var parsed = JSON.parse(t); return Array.isArray(parsed) ? parsed : []; }
    catch (_) { return []; }
  }
  return [];
}

// WebAuthn credential public key is stored as base64url string in DB.
// The library expects Uint8Array on verify.
function b64urlToBytes(s) {
  if (typeof s !== "string") return new Uint8Array();
  var pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  var b64 = (s + pad).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(Buffer.from(b64, "base64"));
}

function bytesToB64url(u8) {
  return Buffer.from(u8).toString("base64url");
}

// ---------- handler ----------

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ success: false, error: "Method not allowed", code: "METHOD" });
  }

  if (!rpConfigOk()) {
    return sendError(res, 500, "CONFIG",
      "WEBAUTHN_RP_ID and WEBAUTHN_ORIGIN must be set on the server.");
  }

  const auth = await requireCreator(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ success: false, error: auth.message, code: auth.code });
  }
  const userId = auth.user.id;
  const admin = getAdminClient();
  const body = readJsonBody(req);
  const action = body.action;

  try {
    /* ---------- registration-options ---------- */
    if (action === "registration-options") {
      // Registration requires the Creator password each time. It is the
      // second factor on initial enrolment.
      const pw = requireCreatorPassword(req, body);
      if (!pw.ok) {
        await logSecurityEvent(userId, "passkey_registration_options", "FAIL",
          { reason: "bad password" });
        return sendError(res, pw.status, pw.code, pw.message);
      }

      // Load any existing credentials to exclude them from being re-registered.
      const { data: existing, error: existingErr } = await admin
        .from(CREDENTIALS_TABLE)
        .select("credential_id, transports")
        .eq("user_id", userId);
      if (existingErr) {
        return sendError(res, 500, "DB", "Could not load existing credentials.");
      }

      const excludeCredentials = (existing || []).map(function (c) {
        return {
          id: c.credential_id,
          transports: normalizeTransports(c.transports),
        };
      });

      const options = await generateRegistrationOptions({
        rpName: "VIC-SOUND",
        rpID: RP_ID,
        userID: Buffer.from(userId, "utf8"),
        userName: auth.user.email || userId,
        userDisplayName: auth.user.email || "Creator",
        attestationType: "none",
        excludeCredentials: excludeCredentials,
        authenticatorSelection: {
          residentKey: "preferred",
          userVerification: "preferred",
        },
      });

      // Store the challenge.
      var ch;
      try {
        ch = await createChallenge(userId, "register");
      } catch (_) {
        return sendError(res, 500, "DB", "Could not store registration challenge.");
      }

      // The library returned its own challenge. We must store THAT value
      // for later verification, not the one our helper generated. Overwrite
      // the helper challenge with the library challenge so we know which to
      // look up in registration-verify.
      //
      // Simplest correct approach: use the library's challenge value as the
      // one we store. Delete the helper row we just created and insert ours.
      try {
        await admin.from(CHALLENGE_TABLE).delete().eq("id", ch.id);
      } catch (_) {}

      const libChallenge = options.challenge;
      const expiresAt = new Date(Date.now() + 300 * 1000).toISOString();
      const { error: insertErr } = await admin.from(CHALLENGE_TABLE).insert({
        user_id: userId,
        challenge: libChallenge,
        purpose: "register",
        expires_at: expiresAt,
        created_at: new Date().toISOString(),
      });
      if (insertErr) {
        return sendError(res, 500, "DB", "Could not store registration challenge.");
      }

      await logSecurityEvent(userId, "passkey_registration_options", "PASS", {});

      return res.status(200).json({
        success: true,
        action: "registration-options",
        options: options,
        existingCredentials: (existing || []).length,
      });
    }

    /* ---------- registration-verify ---------- */
    if (action === "registration-verify") {
      const pw = requireCreatorPassword(req, body);
      if (!pw.ok) {
        await logSecurityEvent(userId, "passkey_registration_verify", "FAIL",
          { reason: "bad password" });
        return sendError(res, pw.status, pw.code, pw.message);
      }

      const response = body.response;
      if (!response || typeof response !== "object" || !response.id) {
        return sendError(res, 400, "VALIDATION", "WebAuthn response is missing.");
      }

      // The library's challenge is stored in creator_webauthn_challenges.
      // We need to find it by user_id and purpose, not by client-supplied value.
      const { data: row, error: rowErr } = await admin
        .from(CHALLENGE_TABLE)
        .select("id, challenge, purpose, expires_at, consumed_at")
        .eq("user_id", userId)
        .eq("purpose", "register")
        .is("consumed_at", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (rowErr || !row) {
        await logSecurityEvent(userId, "passkey_registration_verify", "FAIL",
          { reason: "no active register challenge" });
        return sendError(res, 400, "CHALLENGE", "No active registration challenge.");
      }
      const exp = new Date(row.expires_at).getTime();
      if (!isFinite(exp) || exp < Date.now()) {
        return sendError(res, 400, "CHALLENGE", "Registration challenge expired.");
      }

      var verification;
      try {
        verification = await verifyRegistrationResponse({
          response: response,
          expectedChallenge: row.challenge,
          expectedOrigin: RP_ORIGIN,
          expectedRPID: RP_ID,
          requireUserVerification: false,
        });
      } catch (e) {
        await logSecurityEvent(userId, "passkey_registration_verify", "FAIL",
          { reason: "verification threw", name: e && e.name ? e.name : "Error" });
        return sendError(res, 400, "VERIFY", "Registration verification failed.");
      }

      if (!verification.verified || !verification.registrationInfo) {
        await logSecurityEvent(userId, "passkey_registration_verify", "FAIL",
          { reason: "not verified" });
        return sendError(res, 400, "VERIFY", "Registration could not be verified.");
      }

      // Mark the challenge consumed.
      try {
        await admin.from(CHALLENGE_TABLE)
          .update({ consumed_at: new Date().toISOString() })
          .eq("id", row.id);
      } catch (_) {}

      const info = verification.registrationInfo;
      var credId = info.credentialID;
      var publicKey = info.credentialPublicKey;
      var counter = info.counter || 0;
      var transports = [];
      var deviceType = null;
      var backedUp = false;

      // The library returns fields under either flat or nested shapes
      // depending on version. Handle both.
      if (info.credential) {
        credId = info.credential.id;
        publicKey = info.credential.publicKey;
        counter = info.credential.counter || 0;
        transports = info.credential.transports || [];
      }
      if (typeof credId !== "string") credId = response.id;
      if (publicKey && typeof publicKey !== "string") publicKey = bytesToB64url(publicKey);
      if (verification.registrationInfo.credentialDeviceType) {
        deviceType = verification.registrationInfo.credentialDeviceType;
      } else if (verification.registrationInfo.credential && verification.registrationInfo.credential.deviceType) {
        deviceType = verification.registrationInfo.credential.deviceType;
      }
      if (typeof verification.registrationInfo.credentialBackedUp === "boolean") {
        backedUp = verification.registrationInfo.credentialBackedUp;
      }

      const now = new Date().toISOString();
      const { error: insertErr } = await admin.from(CREDENTIALS_TABLE).insert({
        user_id: userId,
        credential_id: credId,
        public_key: publicKey,
        sign_count: counter,
        transports: transports,
        device_type: deviceType,
        backed_up: backedUp,
        created_at: now,
        last_used_at: null,
        updated_at: now,
      });
      if (insertErr) {
        // Unique constraint violation on credential_id means already registered.
        await logSecurityEvent(userId, "passkey_registration_verify", "FAIL",
          { reason: "db insert failed" });
        return sendError(res, 409, "DUPLICATE", "This credential is already registered.");
      }

      await logSecurityEvent(userId, "passkey_registered", "PASS", {
        credentialIdPrefix: typeof credId === "string" ? credId.slice(0, 8) : null,
        deviceType: deviceType || null,
        backedUp: backedUp,
      });

      return res.status(200).json({
        success: true,
        action: "registration-verify",
        verified: true,
        credentialId: credId,
      });
    }

    /* ---------- authentication-options ---------- */
    if (action === "authentication-options") {
      const purpose = body.purpose;
      if (typeof purpose !== "string" || ALLOWED_AUTH_PURPOSES.indexOf(purpose) === -1) {
        return sendError(res, 400, "VALIDATION",
          "purpose must be one of: " + ALLOWED_AUTH_PURPOSES.join(", "));
      }

      const { data: creds, error: credsErr } = await admin
        .from(CREDENTIALS_TABLE)
        .select("credential_id, transports")
        .eq("user_id", userId);
      if (credsErr) {
        return sendError(res, 500, "DB", "Could not load credentials.");
      }
      if (!creds || creds.length === 0) {
        return sendError(res, 400, "NO_PASSKEY",
          "No passkey is registered for this account. Register one first.");
      }

      const allowCredentials = creds.map(function (c) {
        return {
          id: c.credential_id,
          transports: normalizeTransports(c.transports),
        };
      });

      const options = await generateAuthenticationOptions({
        rpID: RP_ID,
        allowCredentials: allowCredentials,
        userVerification: "preferred",
      });

      // Store the library's challenge value for this purpose.
      const libChallenge = options.challenge;
      const expiresAt = new Date(Date.now() + 300 * 1000).toISOString();
      const { error: insertErr } = await admin.from(CHALLENGE_TABLE).insert({
        user_id: userId,
        challenge: libChallenge,
        purpose: purpose,
        expires_at: expiresAt,
        created_at: new Date().toISOString(),
      });
      if (insertErr) {
        return sendError(res, 500, "DB", "Could not store challenge.");
      }

      await logSecurityEvent(userId, "passkey_authentication_options", "PASS",
        { purpose: purpose });

      return res.status(200).json({
        success: true,
        action: "authentication-options",
        purpose: purpose,
        options: options,
      });
    }

    /* ---------- authentication-verify ---------- */
    if (action === "authentication-verify") {
      const purpose = body.purpose;
      if (typeof purpose !== "string" || ALLOWED_AUTH_PURPOSES.indexOf(purpose) === -1) {
        return sendError(res, 400, "VALIDATION",
          "purpose must be one of: " + ALLOWED_AUTH_PURPOSES.join(", "));
      }

      const response = body.response;
      if (!response || typeof response !== "object" || !response.id) {
        return sendError(res, 400, "VALIDATION", "WebAuthn response is missing.");
      }
      const credentialId = response.id;

      // Find the challenge row by user + purpose, latest unconsumed.
      const { data: row, error: rowErr } = await admin
        .from(CHALLENGE_TABLE)
        .select("id, challenge, purpose, expires_at, consumed_at")
        .eq("user_id", userId)
        .eq("purpose", purpose)
        .is("consumed_at", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (rowErr || !row) {
        await logSecurityEvent(userId, "passkey_authentication_verify", "FAIL",
          { purpose: purpose, reason: "no active challenge" });
        return sendError(res, 400, "CHALLENGE", "No active authentication challenge.");
      }
      const exp = new Date(row.expires_at).getTime();
      if (!isFinite(exp) || exp < Date.now()) {
        return sendError(res, 400, "CHALLENGE", "Authentication challenge expired.");
      }

      // Find the credential in DB.
      const { data: cred, error: credErr } = await admin
        .from(CREDENTIALS_TABLE)
        .select("id, user_id, credential_id, public_key, sign_count, transports, device_type, backed_up")
        .eq("user_id", userId)
        .eq("credential_id", credentialId)
        .maybeSingle();
      if (credErr || !cred) {
        await logSecurityEvent(userId, "passkey_authentication_verify", "FAIL",
          { purpose: purpose, reason: "credential not found" });
        return sendError(res, 400, "CREDENTIAL", "Credential not registered for this account.");
      }

      var publicKeyBytes;
      try { publicKeyBytes = b64urlToBytes(cred.public_key); }
      catch (_) {
        return sendError(res, 500, "DB", "Stored public key is unreadable.");
      }

      var verification;
      try {
        verification = await verifyAuthenticationResponse({
          response: response,
          expectedChallenge: row.challenge,
          expectedOrigin: RP_ORIGIN,
          expectedRPID: RP_ID,
          credential: {
            id: cred.credential_id,
            publicKey: publicKeyBytes,
            counter: Number(cred.sign_count) || 0,
            transports: normalizeTransports(cred.transports),
          },
          requireUserVerification: false,
        });
      } catch (e) {
        await logSecurityEvent(userId, "passkey_authentication_verify", "FAIL",
          { purpose: purpose, reason: "verify threw", name: e && e.name ? e.name : "Error" });
        return sendError(res, 400, "VERIFY", "Authentication verification failed.");
      }

      if (!verification.verified) {
        await logSecurityEvent(userId, "passkey_authentication_verify", "FAIL",
          { purpose: purpose, reason: "not verified" });
        return sendError(res, 400, "VERIFY", "Authentication could not be verified.");
      }

      // Mark challenge consumed.
      try {
        await admin.from(CHALLENGE_TABLE)
          .update({ consumed_at: new Date().toISOString() })
          .eq("id", row.id);
      } catch (_) {}

      // Update sign_count and last_used_at.
      var newCounter = Number(cred.sign_count) || 0;
      if (verification.authenticationInfo) {
        var ai = verification.authenticationInfo;
        if (typeof ai.newCounter === "number") newCounter = ai.newCounter;
        else if (ai.credential && typeof ai.credential.counter === "number") newCounter = ai.credential.counter;
      }
      const now = new Date().toISOString();
      try {
        await admin.from(CREDENTIALS_TABLE)
          .update({
            sign_count: newCounter,
            last_used_at: now,
            updated_at: now,
          })
          .eq("id", cred.id);
      } catch (_) {}

      // This is the event the reset endpoint will look for.
      await logSecurityEvent(userId, "passkey_authenticated", "PASS", {
        purpose: purpose,
      });

      return res.status(200).json({
        success: true,
        action: "authentication-verify",
        purpose: purpose,
        verified: true,
      });
    }

    return sendError(res, 400, "VALIDATION",
      "Unknown action. Use: registration-options, registration-verify, authentication-options, authentication-verify.");
  } catch (e) {
    console.error("creator-passkey error:", e && e.name ? e.name : "Error");
    return sendError(res, 500, "SERVER", "Unexpected server error.");
  }
};
