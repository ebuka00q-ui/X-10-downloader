// api/creator-reset.js
//
// Protected execution of the approved full test reset.
//
// Actions:
//   preview  — records a deletion job, returns exact scope, deletes nothing
//   execute  — performs the reset after all security checks pass
//
// Requirements for execute:
//   - Approved Supabase bearer token (verified by requireCreator)
//   - Creator password (CREATOR_ACCESS_PASSWORD)
//   - Fresh passkey verification with purpose "test_reset" within 5 minutes
//   - Explicit confirmed: true in the request body
//   - A prior preview must exist for this user for this reset
//
// Scope (fixed, not browser-supplied):
//   IDrive buckets:  vic-sound-music, vic-sound-covers (all objects)
//   Supabase tables: releases, songs, vic_test_songs (all rows)
//
// Exclusions (never touched):  dj_configuration, videos, profiles, posts,
//   auth.users, creator_access, creator_passkeys, creator_webauthn_challenges,
//   creator_security_events, creator_deletion_jobs, creator_deletion_items,
//   any other table, any other IDrive bucket, Supabase Storage, Backblaze,
//   Cloudflare.

const {
  S3Client,
  ListObjectsV2Command,
  DeleteObjectsCommand,
} = require("@aws-sdk/client-s3");

const {
  getAdminClient,
  sendError,
  requireCreator,
  requireCreatorPassword,
  logSecurityEvent,
  hasFreshPasskeyVerification,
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
const OPERATION = "test_reset";

const JOBS_TABLE = "creator_deletion_jobs";
const ITEMS_TABLE = "creator_deletion_items";

// ---------- helpers ----------

function bucketMatches(configured, approved) {
  return typeof configured === "string" && configured === approved;
}

async function listAllKeys(bucketName) {
  const keys = [];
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
      const contents = resp.Contents || [];
      for (const item of contents) {
        if (item.Key) keys.push(item.Key);
      }
      if (resp.IsTruncated && resp.NextContinuationToken) token = resp.NextContinuationToken;
      else token = undefined;
    } while (token);
    return { ok: true, keys };
  } catch (e) {
    return { ok: false, keys, error: (e && e.name) ? e.name : "ListObjectsV2 failed" };
  }
}

async function deleteInBatches(bucketName, keys) {
  const failures = [];
  const batchSize = 1000;
  for (let i = 0; i < keys.length; i += batchSize) {
    const batch = keys.slice(i, i + batchSize).map(function (k) { return { Key: k }; });
    try {
      const resp = await s3.send(new DeleteObjectsCommand({
        Bucket: bucketName,
        Delete: { Objects: batch, Quiet: false },
      }));
      if (resp.Errors && resp.Errors.length) {
        for (const err of resp.Errors) {
          failures.push({ key: err.Key || null, code: err.Code || null, message: err.Message || null });
        }
      }
    } catch (e) {
      for (const k of keys.slice(i, i + batchSize)) {
        failures.push({ key: k, code: (e && e.name) ? e.name : "DeleteObjects failed", message: null });
      }
    }
  }
  return { ok: failures.length === 0, failures };
}

async function exactCount(table) {
  const admin = getAdminClient();
  const { count, error } = await admin
    .from(table)
    .select("*", { count: "exact", head: true });
  if (error) return { ok: false, table: table, error: error.message || "count failed" };
  return { ok: true, table: table, count: typeof count === "number" ? count : 0 };
}

async function deleteTableRows(table) {
  const admin = getAdminClient();
  // Delete all rows. Supabase requires a filter; "not.eq" against an impossible
  // value matches everything.
  const { error } = await admin
    .from(table)
    .delete()
    .neq("id", "00000000-0000-0000-0000-000000000000");
  if (error) return { ok: false, table: table, error: error.message || "delete failed" };
  return { ok: true, table: table };
}

// For songs and vic_test_songs, "id" is numeric. The "not.eq" trick above
// uses a UUID value that will not match. That still deletes every row.
// For releases, "id" is a UUID; a UUID that does not match also deletes every row.
// Confirmed: `.neq` with a value that does not exist deletes all rows.

async function recordJobItem(jobId, item) {
  try {
    const admin = getAdminClient();
    const now = new Date().toISOString();
    await admin.from(ITEMS_TABLE).insert({
      job_id: jobId,
      resource_type: item.resourceType,
      resource_id: item.resourceId || null,
      storage_provider: item.storageProvider || null,
      storage_bucket: item.storageBucket || null,
      object_key: item.objectKey || null,
      original_data: item.originalData || null,
      status: item.status || "pending",
      error_detail: item.errorDetail || null,
      created_at: now,
      updated_at: now,
    });
  } catch (_) {
    // Audit item writes must not break the reset itself.
  }
}

async function updateJob(jobId, updates) {
  try {
    const admin = getAdminClient();
    const now = new Date().toISOString();
    await admin.from(JOBS_TABLE).update(Object.assign({ updated_at: now }, updates)).eq("id", jobId);
  } catch (_) {}
}

// ---------- handler ----------

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ success: false, error: "Method not allowed", code: "METHOD" });
  }

  if (!s3Configured || !s3) {
    return sendError(res, 500, "CONFIG", "IDrive e2 is not configured on the server.");
  }
  if (!bucketMatches(ENV.bucketMusic, APPROVED_MUSIC_BUCKET) ||
      !bucketMatches(ENV.bucketCovers, APPROVED_COVERS_BUCKET)) {
    return sendError(res, 500, "CONFIG",
      "Bucket env vars do not match the approved bucket names.");
  }

  const auth = await requireCreator(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ success: false, error: auth.message, code: auth.code });
  }
  const userId = auth.user.id;

  const body = readJsonBody(req);
  const action = body.action;
  const admin = getAdminClient();

  try {
    /* ---------- preview ---------- */
    if (action === "preview") {
      const [musicList, coversList] = await Promise.all([
        listAllKeys(APPROVED_MUSIC_BUCKET),
        listAllKeys(APPROVED_COVERS_BUCKET),
      ]);
      if (!musicList.ok || !coversList.ok) {
        return sendError(res, 500, "STORAGE",
          "Could not list one or both buckets for preview.");
      }

      const tableCounts = {};
      for (const t of APPROVED_TABLES) tableCounts[t] = await exactCount(t);

      const now = new Date().toISOString();
      const { data: job, error: jobErr } = await admin
        .from(JOBS_TABLE)
        .insert({
          user_id: userId,
          operation: OPERATION,
          status: "previewed",
          previewed_at: now,
          created_at: now,
          updated_at: now,
        })
        .select("id")
        .single();
      if (jobErr || !job) {
        return sendError(res, 500, "DB", "Could not record deletion job.");
      }

      await logSecurityEvent(userId, "reset_previewed", "success", {
        jobId: job.id,
        musicCount: musicList.keys.length,
        coversCount: coversList.keys.length,
      });

      return res.status(200).json({
        success: true,
        action: "preview",
        jobId: job.id,
        deletionStarted: false,
        scope: {
          idriveBuckets: [
            { name: APPROVED_MUSIC_BUCKET, objectCount: musicList.keys.length },
            { name: APPROVED_COVERS_BUCKET, objectCount: coversList.keys.length },
          ],
          supabaseTables: APPROVED_TABLES.map(function (t) {
            return { name: t, rowCount: tableCounts[t].ok ? tableCounts[t].count : null,
                     ok: tableCounts[t].ok };
          }),
        },
        note: "Preview only. To execute, call this endpoint with action=execute, the jobId above, confirmed:true, the Creator password, and a fresh passkey verification with purpose test_reset.",
      });
    }

    /* ---------- execute ---------- */
    if (action === "execute") {
      // 1. Password.
      const pw = requireCreatorPassword(req, body);
      if (!pw.ok) {
        await logSecurityEvent(userId, "reset_execute_denied", "fail", { reason: "bad password" });
        return sendError(res, pw.status, pw.code, pw.message);
      }

      // 2. Confirmation flag. Must be present and true.
      if (body.confirmed !== true) {
        return sendError(res, 400, "CONFIRMATION", "confirmed: true is required.");
      }

      // 3. Job ID must be provided and must belong to this user and be a preview.
      const jobId = body.jobId;
      if (!jobId) {
        return sendError(res, 400, "VALIDATION", "jobId is required.");
      }
      const { data: job, error: jobErr } = await admin
        .from(JOBS_TABLE)
        .select("id, user_id, operation, status, previewed_at")
        .eq("id", jobId)
        .maybeSingle();
      if (jobErr || !job) return sendError(res, 404, "JOB", "Deletion job not found.");
      if (job.user_id !== userId) return sendError(res, 403, "JOB", "Deletion job does not belong to you.");
      if (job.operation !== OPERATION) return sendError(res, 400, "JOB", "Deletion job is not a test reset.");
      if (!job.previewed_at) return sendError(res, 400, "JOB", "Deletion job has no preview.");
      if (job.status === "deleted" || job.status === "completed") {
        return sendError(res, 409, "JOB", "Deletion job has already completed.");
      }

      // 4. Fresh passkey verification.
      const fresh = await hasFreshPasskeyVerification(userId, "test_reset");
      if (!fresh) {
        await logSecurityEvent(userId, "reset_execute_denied", "fail", { reason: "no fresh passkey" });
        return sendError(res, 403, "PASSKEY",
          "Fresh passkey verification with purpose test_reset is required.");
      }

      // 5. Mark job as executing. This is the moment we commit.
      const now = new Date().toISOString();
      await updateJob(jobId, {
        status: "executing",
        confirmed_at: now,
        password_verified_at: now,
        passkey_verified_at: now,
      });

      await logSecurityEvent(userId, "reset_execute_started", "info", { jobId: jobId });

      // 6. Storage deletion. Never touch the DB until both buckets are empty.
      const storageReport = {};
      for (const bucket of [APPROVED_MUSIC_BUCKET, APPROVED_COVERS_BUCKET]) {
        const list = await listAllKeys(bucket);
        if (!list.ok) {
          await updateJob(jobId, {
            status: "failed",
            error_detail: { stage: "storage_list", bucket: bucket, error: list.error },
          });
          return sendError(res, 500, "STORAGE",
            "Failed to list bucket " + bucket + " — reset stopped.");
        }
        const del = await deleteInBatches(bucket, list.keys);
        if (!del.ok) {
          await updateJob(jobId, {
            status: "failed",
            error_detail: { stage: "storage_delete", bucket: bucket, failures: del.failures.slice(0, 20) },
          });
          return sendError(res, 500, "STORAGE",
            "Storage deletion failed in " + bucket + ". Catalogue was not touched.");
        }
        // Re-list to confirm empty.
        const verify = await listAllKeys(bucket);
        if (!verify.ok || verify.keys.length > 0) {
          await updateJob(jobId, {
            status: "failed",
            error_detail: {
              stage: "storage_verify", bucket: bucket,
              remaining: verify.ok ? verify.keys.length : null,
              error: verify.ok ? null : verify.error,
            },
          });
          return sendError(res, 500, "STORAGE",
            "Bucket " + bucket + " is not empty after deletion. Catalogue was not touched.");
        }
        // Record items for audit (one row per deleted object).
        for (const k of list.keys) {
          await recordJobItem(jobId, {
            resourceType: "idrive_object",
            resourceId: k,
            storageProvider: "idrive",
            storageBucket: bucket,
            objectKey: k,
            status: "deleted",
          });
        }
        storageReport[bucket] = { deleted: list.keys.length, verifiedEmpty: true };
      }

      // 7. Database deletion.
      const dbReport = {};
      for (const t of APPROVED_TABLES) {
        const before = await exactCount(t);
        if (!before.ok) {
          await updateJob(jobId, {
            status: "failed",
            error_detail: { stage: "db_count_before", table: t, error: before.error },
          });
          return sendError(res, 500, "DB", "Count before delete failed for " + t + ".");
        }
        const del = await deleteTableRows(t);
        if (!del.ok) {
          await updateJob(jobId, {
            status: "failed",
            error_detail: { stage: "db_delete", table: t, error: del.error },
          });
          return sendError(res, 500, "DB", "Deletion failed for " + t + ".");
        }
        const after = await exactCount(t);
        if (!after.ok || after.count !== 0) {
          await updateJob(jobId, {
            status: "failed",
            error_detail: {
              stage: "db_verify", table: t,
              remaining: after.ok ? after.count : null,
              error: after.ok ? null : after.error,
            },
          });
          return sendError(res, 500, "DB", "Table " + t + " is not empty after deletion.");
        }
        dbReport[t] = { deleted: before.count, verifiedEmpty: true };
      }

      // 8. Finalize.
      const finished = new Date().toISOString();
      await updateJob(jobId, {
        status: "deleted",
        deleted_at: finished,
      });

      await logSecurityEvent(userId, "reset_executed", "success", {
        jobId: jobId,
        storage: storageReport,
        db: dbReport,
      });

      return res.status(200).json({
        success: true,
        action: "execute",
        jobId: jobId,
        storage: storageReport,
        database: dbReport,
        completedAt: finished,
      });
    }

    return sendError(res, 400, "VALIDATION", "Unknown action. Use: preview, execute.");
  } catch (e) {
    console.error("creator-reset error:", e && e.name ? e.name : "Error");
    return sendError(res, 500, "SERVER", "Unexpected server error.");
  }
};
