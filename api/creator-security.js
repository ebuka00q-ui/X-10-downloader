// api/creator-security.js
//
// Read-only Creator Security dashboard API.
// Actions: status | stats | reset-preview
//
// This endpoint never deletes. DeleteObject and SQL DELETE are absent
// from this file. Reset execution lives in api/creator-reset.js.

const {
  S3Client,
  HeadBucketCommand,
  ListObjectsV2Command,
} = require("@aws-sdk/client-s3");

const {
  getAdminClient,
  sendError,
  requireCreator,
  logSecurityEvent,
  readJsonBody,
} = require("../lib/creator-security");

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

const APPROVED_MUSIC_BUCKET = "vic-sound-music";
const APPROVED_COVERS_BUCKET = "vic-sound-covers";
const APPROVED_TABLES = ["releases", "songs", "vic_test_songs"];

const EXCLUDED_RESOURCES = [
  "Supabase Storage bucket: music",
  "Supabase Storage bucket: covers",
  "table: dj_configuration",
  "table: videos",
  "table: profiles",
  "table: posts",
  "table: auth.users",
  "table: creator_access",
  "table: creator_passkeys",
  "table: creator_webauthn_challenges",
  "table: creator_security_events",
  "table: creator_deletion_jobs",
  "table: creator_deletion_items",
  "any other database table",
  "any other IDrive bucket",
  "any Backblaze or Cloudflare storage",
];

function bucketNameMatchesConfigured(configured, approved) {
  return typeof configured === "string" && configured === approved;
}

async function checkBucket(bucketName) {
  if (!bucketName) {
    return { ok: false, bucketName: null, error: "bucket env var is not set" };
  }
  try {
    await s3.send(new HeadBucketCommand({ Bucket: bucketName }));
    return { ok: true, bucketName: bucketName };
  } catch (e) {
    return {
      ok: false,
      bucketName: bucketName,
      error: (e && e.name) ? e.name : "HeadBucket failed",
    };
  }
}

async function listAllObjects(bucketName) {
  let count = 0;
  let totalBytes = 0;
  let pages = 0;
  let truncated = false;
  let token = undefined;
  try {
    do {
      const resp = await s3.send(
        new ListObjectsV2Command({
          Bucket: bucketName,
          ContinuationToken: token,
          MaxKeys: 1000,
        })
      );
      pages++;
      const contents = resp.Contents || [];
      for (const item of contents) {
        count++;
        totalBytes += Number(item.Size || 0);
      }
      if (resp.IsTruncated && resp.NextContinuationToken) {
        token = resp.NextContinuationToken;
      } else {
        token = undefined;
        if (resp.IsTruncated) truncated = true;
      }
    } while (token);
    return { ok: true, count, totalBytes, pages, truncated };
  } catch (e) {
    return {
      ok: false,
      error: (e && e.name) ? e.name : "ListObjectsV2 failed",
      count,
      totalBytes,
      pages,
      truncated,
    };
  }
}

async function exactCount(table) {
  const admin = getAdminClient();
  const { count, error } = await admin
    .from(table)
    .select("*", { count: "exact", head: true });
  if (error) return { ok: false, table, error: error.message || "count failed" };
  return { ok: true, table, count: typeof count === "number" ? count : 0 };
}

async function checkSupabase() {
  try {
    const admin = getAdminClient();
    const { error } = await admin.from("creator_access").select("user_id").limit(1);
    if (error) return { ok: false, error: error.message || "query failed" };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e && e.message) ? e.message : "connection failed" };
  }
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ success: false, error: "Method not allowed", code: "METHOD" });
  }

  const auth = await requireCreator(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ success: false, error: auth.message, code: auth.code });
  }
  const userId = auth.user.id;

  if (!s3Configured || !s3) {
    return sendError(res, 500, "CONFIG", "IDrive e2 is not configured on the server.");
  }

  const body = readJsonBody(req);
  const action = body.action;

  try {
    if (action === "status") {
      const sb = await checkSupabase();
      const music = await checkBucket(ENV.bucketMusic);
      const covers = await checkBucket(ENV.bucketCovers);

      await logSecurityEvent(userId, "dashboard_status", "PASS", {
        supabase: sb.ok,
        music: music.ok,
        covers: covers.ok,
      });

      return res.status(200).json({
        success: true,
        action: "status",
        supabase: {
          ok: sb.ok,
          error: sb.ok ? null : sb.error,
        },
        idrive: {
          endpointConfigured: !!ENV.endpoint,
          regionConfigured: !!ENV.region,
          credentialsConfigured: !!(ENV.accessKeyId && ENV.secretAccessKey),
          music: {
            bucketName: APPROVED_MUSIC_BUCKET,
            envMatchesApproved: bucketNameMatchesConfigured(ENV.bucketMusic, APPROVED_MUSIC_BUCKET),
            ok: music.ok,
            error: music.ok ? null : (music.error || null),
          },
          covers: {
            bucketName: APPROVED_COVERS_BUCKET,
            envMatchesApproved: bucketNameMatchesConfigured(ENV.bucketCovers, APPROVED_COVERS_BUCKET),
            ok: covers.ok,
            error: covers.ok ? null : (covers.error || null),
          },
        },
      });
    }

    if (action === "stats") {
      if (!bucketNameMatchesConfigured(ENV.bucketMusic, APPROVED_MUSIC_BUCKET) ||
          !bucketNameMatchesConfigured(ENV.bucketCovers, APPROVED_COVERS_BUCKET)) {
        return sendError(res, 500, "CONFIG",
          "Bucket env vars do not match the approved bucket names.");
      }

      const [music, covers] = await Promise.all([
        listAllObjects(APPROVED_MUSIC_BUCKET),
        listAllObjects(APPROVED_COVERS_BUCKET),
      ]);

      const tableCounts = {};
      for (const t of APPROVED_TABLES) {
        tableCounts[t] = await exactCount(t);
      }

      await logSecurityEvent(userId, "dashboard_stats", "PASS", {
        musicCount: music.count,
        coversCount: covers.count,
      });

      return res.status(200).json({
        success: true,
        action: "stats",
        musicBucket: {
          bucketName: APPROVED_MUSIC_BUCKET,
          ok: music.ok,
          error: music.ok ? null : (music.error || null),
          objectCount: music.ok ? music.count : null,
          totalBytes: music.ok ? music.totalBytes : null,
          pagesScanned: music.pages,
          truncated: music.truncated,
        },
        coversBucket: {
          bucketName: APPROVED_COVERS_BUCKET,
          ok: covers.ok,
          error: covers.ok ? null : (covers.error || null),
          objectCount: covers.ok ? covers.count : null,
          totalBytes: covers.ok ? covers.totalBytes : null,
          pagesScanned: covers.pages,
          truncated: covers.truncated,
        },
        database: {
          releases: tableCounts["releases"],
          songs: tableCounts["songs"],
          vic_test_songs: tableCounts["vic_test_songs"],
        },
        quota: {
          available: false,
          reason: "Supabase quota figures are not exposed to this function.",
        },
      });
    }

    if (action === "reset-preview") {
      if (!bucketNameMatchesConfigured(ENV.bucketMusic, APPROVED_MUSIC_BUCKET) ||
          !bucketNameMatchesConfigured(ENV.bucketCovers, APPROVED_COVERS_BUCKET)) {
        return sendError(res, 500, "CONFIG",
          "Bucket env vars do not match the approved bucket names.");
      }

      const [music, covers] = await Promise.all([
        listAllObjects(APPROVED_MUSIC_BUCKET),
        listAllObjects(APPROVED_COVERS_BUCKET),
      ]);

      const tableCounts = {};
      for (const t of APPROVED_TABLES) {
        tableCounts[t] = await exactCount(t);
      }

      await logSecurityEvent(userId, "reset_preview_viewed", "INFO", {
        musicCount: music.count,
        coversCount: covers.count,
      });

      return res.status(200).json({
        success: true,
        action: "reset-preview",
        deletionStarted: false,
        scope: {
          idriveBuckets: [
            { name: APPROVED_MUSIC_BUCKET, objectCount: music.ok ? music.count : null,
              totalBytes: music.ok ? music.totalBytes : null, ok: music.ok },
            { name: APPROVED_COVERS_BUCKET, objectCount: covers.ok ? covers.count : null,
              totalBytes: covers.ok ? covers.totalBytes : null, ok: covers.ok },
          ],
          supabaseTables: [
            { name: "releases", rowCount: tableCounts["releases"].ok ? tableCounts["releases"].count : null, ok: tableCounts["releases"].ok },
            { name: "songs", rowCount: tableCounts["songs"].ok ? tableCounts["songs"].count : null, ok: tableCounts["songs"].ok },
            { name: "vic_test_songs", rowCount: tableCounts["vic_test_songs"].ok ? tableCounts["vic_test_songs"].count : null, ok: tableCounts["vic_test_songs"].ok },
          ],
        },
        excluded: EXCLUDED_RESOURCES,
        note: "This is a preview. No deletion has started. Execute the reset through api/creator-reset.js only.",
      });
    }

    return sendError(res, 400, "VALIDATION", "Unknown action.");
  } catch (e) {
    console.error("creator-security error:", e && e.name ? e.name : "Error");
    return sendError(res, 500, "SERVER", "Unexpected server error.");
  }
};
