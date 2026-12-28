// api/public-media.js
//
// Public media endpoint for the VIC-SOUND Listener.
//
// Receives POST requests from the browser with an asset type and a record ID.
// Looks up the storage key in Supabase using server-side credentials, verifies
// the record is published, generates a short-lived signed GET URL for the
// object in IDrive e2, and returns only the URL and non-secret metadata.
//
// No Creator password. Anonymous requests are allowed, but only for records
// that are genuinely published (song.status === "published" AND
// parent release.status === "published", or release.status === "published"
// for release covers).
//
// Never returns storage keys, bucket names, credentials, or endpoint config.

const { S3Client, GetObjectCommand, HeadObjectCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const { createClient } = require("@supabase/supabase-js");

const ENV = {
  endpoint:        process.env.IDRIVE_E2_ENDPOINT        || null,
  region:          process.env.IDRIVE_E2_REGION          || null,
  accessKeyId:     process.env.IDRIVE_E2_ACCESS_KEY_ID   || null,
  secretAccessKey: process.env.IDRIVE_E2_SECRET_ACCESS_KEY || null,
  bucketMusic:     process.env.IDRIVE_E2_BUCKET_MUSIC    || null,
  bucketCovers:    process.env.IDRIVE_E2_BUCKET_COVERS   || null,
};

const s3Configured = !!(ENV.endpoint && ENV.accessKeyId && ENV.secretAccessKey);

const s3 = s3Configured
  ? new S3Client({
      endpoint: ENV.endpoint,
      region: ENV.region || "us-east-1",
      credentials: { accessKeyId: ENV.accessKeyId, secretAccessKey: ENV.secretAccessKey },
      forcePathStyle: true,
    })
  : null;

// Supabase client — server-only. The service-role key never leaves the function.
const supabase =
  process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

// --- Key validation (equivalent to validPublishKey in api/idrive-lab-storage.js) ---
// Preserves the exact rules from the existing helper.
const AUDIO_EXT = ["mp3", "wav", "m4a", "aac", "ogg", "flac", "webm"];
const IMAGE_EXT = ["jpg", "jpeg", "png", "webp"];
const PUBLISH_KEY_PATTERN = new RegExp(
  "^test-publish/(audio|covers)/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\\.(" +
    AUDIO_EXT.concat(IMAGE_EXT).join("|") +
    ")$",
  "i"
);

function validPublishKey(key) {
  if (typeof key !== "string") return false;
  if (key.length < 20 || key.length > 300) return false;
  if (key.startsWith("/") || key.startsWith(".")) return false;
  if (key.includes("..") || key.includes("\\")) return false;
  if (!PUBLISH_KEY_PATTERN.test(key)) return false;
  var m = key.match(/^test-publish\/(audio|covers)\/[^.]+\.([a-z0-9]+)$/i);
  if (!m) return false;
  var ns = m[1].toLowerCase();
  var ext = m[2].toLowerCase();
  if (ns === "audio" && AUDIO_EXT.indexOf(ext) === -1) return false;
  if (ns === "covers" && IMAGE_EXT.indexOf(ext) === -1) return false;
  return true;
}

// --- Helpers ---

function fail(res, status, error, code) {
  return res.status(status).json({ success: false, error: error, code: code });
}

function noStore(res) {
  res.setHeader("Cache-Control", "no-store");
}

// Only one shape of POST body is accepted. Never read a bucket, a raw key,
// a prefix, or any credential field from the browser.
function validateBody(body) {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "request body must be a JSON object", code: "VALIDATION" };
  }
  var asset = body.asset;
  if (asset !== "audio" && asset !== "song-cover" && asset !== "release-cover") {
    return { ok: false, error: "invalid asset", code: "VALIDATION" };
  }
  if (asset === "audio" || asset === "song-cover") {
    var songId = Number(body.songId);
    if (!Number.isSafeInteger(songId) || songId <= 0) {
      return { ok: false, error: "invalid songId", code: "VALIDATION" };
    }
    return { ok: true, asset: asset, songId: songId };
  }
  // release-cover
  var releaseId = body.releaseId;
  if (
    typeof releaseId !== "string" ||
    releaseId.length < 1 ||
    releaseId.length > 100 ||
    releaseId.indexOf("/") !== -1 ||
    releaseId.indexOf("\\") !== -1 ||
    releaseId.indexOf("..") !== -1
  ) {
    return { ok: false, error: "invalid releaseId", code: "VALIDATION" };
  }
  return { ok: true, asset: asset, releaseId: releaseId };
}

// --- Handler ---

module.exports = async function handler(req, res) {
  noStore(res);

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ success: false, error: "Method not allowed", code: "METHOD" });
  }

  if (!s3Configured || !s3) {
    return fail(res, 500, "IDrive e2 is not configured on the server", "CONFIG");
  }
  if (!supabase) {
    return fail(res, 500, "Supabase is not configured on the server", "CONFIG");
  }

  var body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch (_) {
      return fail(res, 400, "request body is not valid JSON", "VALIDATION");
    }
  }

  var v = validateBody(body);
  if (!v.ok) return fail(res, 400, v.error, v.code);

  try {
    if (v.asset === "audio" || v.asset === "song-cover") {
      // 1. Look up song by numeric ID.
      const { data: song, error: songErr } = await supabase
        .from("songs")
        .select("id, status, release_id, audio_storage_key, cover_storage_key")
        .eq("id", v.songId)
        .maybeSingle();

      if (songErr) return fail(res, 500, "database lookup failed", "DB");
      if (!song) return fail(res, 404, "song not found", "NOT_FOUND");
      if (song.status !== "published") {
        return fail(res, 403, "song is not published", "NOT_PUBLISHED");
      }
      if (!song.release_id) {
        return fail(res, 404, "song has no parent release", "NOT_FOUND");
      }

      // 2. Look up parent release.
      const { data: rel, error: relErr } = await supabase
        .from("releases")
        .select("id, status")
        .eq("id", song.release_id)
        .maybeSingle();

      if (relErr) return fail(res, 500, "database lookup failed", "DB");
      if (!rel) return fail(res, 404, "parent release not found", "NOT_FOUND");
      if (rel.status !== "published") {
        return fail(res, 403, "parent release is not published", "NOT_PUBLISHED");
      }

      // 3. Resolve the key.
      var key = v.asset === "audio" ? song.audio_storage_key : song.cover_storage_key;
      if (!key || typeof key !== "string") {
        return fail(res, 404, "no media key stored for this record", "KEY_MISSING");
      }
      if (!validPublishKey(key)) {
        return fail(res, 400, "media key is outside the permitted namespace", "KEY_NAMESPACE");
      }
      var expectedPrefix = v.asset === "audio" ? "test-publish/audio/" : "test-publish/covers/";
      if (key.indexOf(expectedPrefix) !== 0) {
        return fail(res, 400, "media key namespace does not match asset", "KEY_NAMESPACE");
      }

      var bucket = v.asset === "audio" ? ENV.bucketMusic : ENV.bucketCovers;
      if (!bucket) return fail(res, 500, "bucket is not configured on the server", "CONFIG");

      return await signAndReturn(res, bucket, key, v.asset);
    }

    // release-cover
    const { data: rel, error: relErr } = await supabase
      .from("releases")
      .select("id, status, cover_storage_key")
      .eq("id", v.releaseId)
      .maybeSingle();

    if (relErr) return fail(res, 500, "database lookup failed", "DB");
    if (!rel) return fail(res, 404, "release not found", "NOT_FOUND");
    if (rel.status !== "published") {
      return fail(res, 403, "release is not published", "NOT_PUBLISHED");
    }
    var key2 = rel.cover_storage_key;
    if (!key2 || typeof key2 !== "string") {
      return fail(res, 404, "no cover key stored for this release", "KEY_MISSING");
    }
    if (!validPublishKey(key2)) {
      return fail(res, 400, "media key is outside the permitted namespace", "KEY_NAMESPACE");
    }
    if (key2.indexOf("test-publish/covers/") !== 0) {
      return fail(res, 400, "media key namespace does not match asset", "KEY_NAMESPACE");
    }

    var bucket2 = ENV.bucketCovers;
    if (!bucket2) return fail(res, 500, "covers bucket is not configured on the server", "CONFIG");

    return await signAndReturn(res, bucket2, key2, "release-cover");
  } catch (e) {
    // Do not expose details. Log a minimal line without secrets.
    console.error("public-media error:", e && e.name ? e.name : "Error");
    return fail(res, 500, "unexpected server error", "SERVER");
  }
};

async function signAndReturn(res, bucket, key, asset) {
  var contentType = null;
  var byteLength = null;

  // Best-effort HEAD for metadata. Failure here is not fatal.
  try {
    const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    if (typeof head.ContentLength === "number") byteLength = head.ContentLength;
    if (head.ContentType) contentType = head.ContentType;
  } catch (_) {
    // ignore
  }

  var url;
  try {
    url = await getSignedUrl(
      s3,
      new GetObjectCommand({ Bucket: bucket, Key: key }),
      { expiresIn: 300 }
    );
  } catch (_) {
    return fail(res, 500, "could not sign URL", "SIGNING");
  }

  var expiresAt = new Date(Date.now() + 300 * 1000).toISOString();

  // Do not log the URL. Do not include the key, bucket, or endpoint in the response.
  return res.status(200).json({
    success: true,
    asset: asset,
    url: url,
    expiresAt: expiresAt,
    expiresInSeconds: 300,
    contentType: contentType,
    byteLength: byteLength,
  });
}
