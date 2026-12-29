// api/delete-song.js
// Protected VIC-SOUND Creator cleanup endpoint.
// Deletes complete releases (including every track in an album), never an
// individual track. Storage scope is deliberately limited to test-publish/.

const crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");
const {
  S3Client,
  ListObjectsV2Command,
  DeleteObjectCommand,
  HeadObjectCommand
} = require("@aws-sdk/client-s3");

const ENV = {
  supabaseUrl: process.env.SUPABASE_URL,
  supabaseKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  endpoint: process.env.IDRIVE_E2_ENDPOINT,
  region: process.env.IDRIVE_E2_REGION || "us-east-1",
  accessKeyId: process.env.IDRIVE_E2_ACCESS_KEY_ID,
  secretAccessKey: process.env.IDRIVE_E2_SECRET_ACCESS_KEY,
  musicBucket: process.env.IDRIVE_E2_BUCKET_MUSIC,
  coversBucket: process.env.IDRIVE_E2_BUCKET_COVERS
};

const PREFIX = "test-publish/";
const ALL_CONFIRMATION = "DELETE ALL TEST-PUBLISH DATA";

const supabase = ENV.supabaseUrl && ENV.supabaseKey
  ? createClient(ENV.supabaseUrl, ENV.supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    })
  : null;

const s3Configured = !!(
  ENV.endpoint && ENV.region && ENV.accessKeyId && ENV.secretAccessKey &&
  ENV.musicBucket && ENV.coversBucket
);

const s3 = s3Configured
  ? new S3Client({
      endpoint: ENV.endpoint,
      region: ENV.region || "us-east-1",
      forcePathStyle: true,
      credentials: {
        accessKeyId: ENV.accessKeyId,
        secretAccessKey: ENV.secretAccessKey
      }
    })
  : null;

function authorized(req) {
  const expected = process.env.CREATOR_ACCESS_PASSWORD;
  const supplied = req.headers["x-creator-password"];
  if (typeof expected !== "string" || expected.length < 12 ||
      typeof supplied !== "string") return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function isTestKey(value) {
  return typeof value === "string" && value.startsWith(PREFIX) &&
    !value.includes("..") && !value.startsWith("/") &&
    value.length <= 500;
}

function fail(res, status, message, extra) {
  return res.status(status).json(Object.assign({ success: false, error: message }, extra || {}));
}

async function getAllRows(table, columns) {
  const all = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from(table).select(columns).range(from, from + pageSize - 1);
    if (error) throw new Error(table + " query failed: " + error.message);
    const rows = data || [];
    all.push(...rows);
    if (rows.length < pageSize) break;
  }
  return all;
}

async function listBucketKeys(bucket) {
  const keys = [];
  let token;
  do {
    const result = await s3.send(new ListObjectsV2Command({
      Bucket: bucket,
      Prefix: PREFIX,
      ContinuationToken: token,
      MaxKeys: 1000
    }));
    for (const item of result.Contents || []) {
      if (item.Key && isTestKey(item.Key)) keys.push(item.Key);
    }
    token = result.IsTruncated ? result.NextContinuationToken : undefined;
    if (result.IsTruncated && !token) {
      throw new Error("IDrive returned a truncated listing without a continuation token.");
    }
  } while (token);
  return keys;
}

async function previewRelease(releaseId) {
  const { data: release, error: releaseError } = await supabase
    .from("releases").select("*").eq("id", releaseId).maybeSingle();
  if (releaseError) throw new Error("Release lookup failed: " + releaseError.message);
  if (!release) return null;

  const { data: songs, error: songsError } = await supabase
    .from("songs").select("*").eq("release_id", releaseId);
  if (songsError) throw new Error("Song lookup failed: " + songsError.message);

  const rows = songs || [];
  const keys = new Set();

  // Do not remove database rows if their linked storage is outside the test
  // prefix. That protects real/non-test media from accidental deletion.
  for (const song of rows) {
    if (song.audio_storage_key) {
      if (!isTestKey(song.audio_storage_key)) {
        throw new Error("Refusing deletion: a track points outside test-publish/.");
      }
      keys.add(song.audio_storage_key);
    }
    if (song.cover_storage_key) {
      if (!isTestKey(song.cover_storage_key)) {
        throw new Error("Refusing deletion: a track cover points outside test-publish/.");
      }
      keys.add(song.cover_storage_key);
    }
  }

  if (release.cover_storage_key) {
    if (!isTestKey(release.cover_storage_key)) {
      throw new Error("Refusing deletion: the release cover points outside test-publish/.");
    }
    keys.add(release.cover_storage_key);
  }

  if (!rows.length && !keys.size) {
    throw new Error("This release has no linked test-publish media. It was not selected for test cleanup.");
  }

  return {
    release,
    songs: rows,
    objectKeys: Array.from(keys),
    releaseType: release.release_type || "unknown",
    albumGroup: ["album", "ep", "compilation", "mixtape"].includes(release.release_type)
  };
}

async function deleteAndVerify(bucket, key) {
  await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  try {
    await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return { key, bucket, verified: false, result: "STILL_EXISTS" };
  } catch (error) {
    const status = error && error.$metadata && error.$metadata.httpStatusCode;
    const code = error && (error.name || error.Code || error.code);
    if (status === 404 || code === "NotFound" || code === "NoSuchKey") {
      return { key, bucket, verified: true, result: "DELETED_AND_ABSENCE_VERIFIED" };
    }
    return {
      key, bucket, verified: false, result: "DELETE_SENT_BUT_ABSENCE_UNVERIFIED",
      error: error.message || String(error)
    };
  }
}

async function deleteStorageKeys(keys) {
  const results = [];
  const unique = Array.from(new Set(keys));
  for (const key of unique) {
    const bucket = key.includes("/covers/") ? ENV.coversBucket : ENV.musicBucket;
    results.push(await deleteAndVerify(bucket, key));
  }
  return results;
}

async function removeReleaseRecords(releaseId) {
  // Child rows first to avoid a foreign-key violation.
  const { error: songDeleteError } = await supabase
    .from("songs").delete().eq("release_id", releaseId);
  if (songDeleteError) {
    throw new Error("Storage cleanup was verified, but song-row deletion failed: " + songDeleteError.message);
  }

  const { error: releaseDeleteError } = await supabase
    .from("releases").delete().eq("id", releaseId);
  if (releaseDeleteError) {
    throw new Error("Song rows were deleted, but release-row deletion failed: " + releaseDeleteError.message);
  }
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return fail(res, 405, "Method not allowed.");
  }
  if (!authorized(req)) return fail(res, 401, "Creator authorization required.");
  if (!supabase) return fail(res, 500, "Supabase service is not configured.");
  if (!s3Configured || !s3) {
    return fail(res, 500, "IDrive e2 is not fully configured. No deletion was attempted.");
  }

  const body = req.body || {};
  const action = body.action;

  try {

    if (action === "storage-inventory") {
      const limit = Math.max(1, Math.min(Number(body.limit) || 100, 250));
      const targets = [
        { asset: "music", bucket: ENV.musicBucket },
        { asset: "covers", bucket: ENV.coversBucket }
      ];
      const inventory = [];
      for (const target of targets) {
        let token;
        let truncated = false;
        let scanned = 0;
        const objects = [];
        do {
          const page = await s3.send(new ListObjectsV2Command({
            Bucket: target.bucket,
            MaxKeys: Math.min(1000, limit - scanned),
            ContinuationToken: token
          }));
          for (const item of page.Contents || []) {
            scanned++;
            if (objects.length < limit) {
              objects.push({
                key: item.Key,
                sizeBytes: Number(item.Size || 0),
                lastModified: item.LastModified ? item.LastModified.toISOString() : null,
                scope: item.Key && item.Key.startsWith(PREFIX) ? "test-publish" :
                  item.Key && item.Key.startsWith("diagnostic/") ? "diagnostic" : "other"
              });
            }
          }
          if (page.IsTruncated && page.NextContinuationToken && scanned < limit) {
            token = page.NextContinuationToken;
          } else {
            truncated = !!page.IsTruncated;
            token = undefined;
          }
        } while (token);
        inventory.push({
          asset: target.asset,
          bucket: target.bucket,
          objects,
          returned: objects.length,
          truncated,
          note: truncated ? "Listing is capped; more objects may exist." : "Listing complete."
        });
      }
      return res.status(200).json({ success: true, inventory });
    }

    if (action === "preview-release" || action === "delete-release") {
      const releaseId = body.releaseId;
      if (typeof releaseId !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(releaseId)) {
        return fail(res, 400, "A valid release ID is required.");
      }

      const info = await previewRelease(releaseId);
      if (!info) return fail(res, 404, "Release not found.");

      if (action === "preview-release") {
        return res.status(200).json({
          success: true,
          mode: "PREVIEW_ONLY",
          release: {
            id: info.release.id,
            title: info.release.title,
            artist: info.release.artist,
            release_type: info.releaseType,
            status: info.release.status
          },
          trackCount: info.songs.length,
          albumWillBeDeletedAsOneGroup: info.albumGroup,
          objectCount: info.objectKeys.length,
          objectKeys: info.objectKeys
        });
      }

      if (body.confirmReleaseId !== releaseId) {
        return fail(res, 400, "Deletion confirmation does not match the selected release ID.");
      }

      const storageResults = await deleteStorageKeys(info.objectKeys);
      const storageFailures = storageResults.filter(item => !item.verified);
      if (storageFailures.length) {
        return fail(res, 502,
          "Storage deletion could not be fully verified. Database records were left in place.",
          { storageResults, databaseDeleted: false });
      }

      await removeReleaseRecords(releaseId);
      return res.status(200).json({
        success: true,
        verified: true,
        message: "Complete release and all its tracks deleted; linked test storage absence verified.",
        releaseId,
        deletedTrackCount: info.songs.length,
        storageResults,
        databaseDeleted: true
      });
    }

    if (action === "preview-all" || action === "delete-all") {
      const [releases, songs, musicKeys, coverKeys] = await Promise.all([
        getAllRows("releases", "*"),
        getAllRows("songs", "*"),
        listBucketKeys(ENV.musicBucket),
        listBucketKeys(ENV.coversBucket)
      ]);

      const eligible = [];
      for (const release of releases) {
        const linkedSongs = songs.filter(song => song.release_id === release.id);
        const hasTestMedia =
          isTestKey(release.cover_storage_key) ||
          linkedSongs.some(song =>
            isTestKey(song.audio_storage_key) ||
            isTestKey(song.cover_storage_key)
          );

        // Leave unrelated releases completely alone. If a release has any
        // test-publish media, validate every linked key before selecting it.
        if (!hasTestMedia) continue;

        try {
          const info = await previewRelease(release.id);
          if (info) eligible.push(info);
        } catch (error) {
          return fail(res, 409, "Delete All stopped: a test-linked release also contains an unsafe or mixed-storage reference. " + error.message, {
            databaseDeleted: false,
            unsafeReleaseId: release.id
          });
        }
      }

      const allKeys = Array.from(new Set([...musicKeys, ...coverKeys]));
      const preview = {
        success: true,
        mode: "PREVIEW_ONLY",
        releaseCount: eligible.length,
        songCount: eligible.reduce((sum, item) => sum + item.songs.length, 0),
        musicBucket: ENV.musicBucket,
        musicObjectCount: musicKeys.length,
        coversBucket: ENV.coversBucket,
        coverObjectCount: coverKeys.length,
        totalTestPublishObjects: allKeys.length,
        scope: "Only objects under test-publish/ and releases linked to test-publish media. diagnostic/ objects are excluded."
      };

      if (action === "preview-all") return res.status(200).json(preview);

      if (body.confirmation !== ALL_CONFIRMATION) {
        return fail(res, 400, 'Type the exact confirmation phrase: ' + ALL_CONFIRMATION);
      }

      const storageResults = [];
      for (const key of allKeys) {
        const bucket = musicKeys.includes(key) ? ENV.musicBucket : ENV.coversBucket;
        storageResults.push(await deleteAndVerify(bucket, key));
      }
      const storageFailures = storageResults.filter(item => !item.verified);
      if (storageFailures.length) {
        return fail(res, 502,
          "Some IDrive objects could not be verified absent. Database records were not deleted.",
          { storageResults, databaseDeleted: false, preview });
      }

      // Delete all eligible child rows, then parent rows. Each release is
      // independently constrained to the test-publish namespace above.
      for (const info of eligible) {
        const { error } = await supabase.from("songs").delete().eq("release_id", info.release.id);
        if (error) {
          return fail(res, 500, "Storage is deleted, but song-row cleanup stopped: " + error.message,
            { storageResults, databaseDeleted: false, stoppedAtReleaseId: info.release.id });
        }
      }
      for (const info of eligible) {
        const { error } = await supabase.from("releases").delete().eq("id", info.release.id);
        if (error) {
          return fail(res, 500, "Storage and song rows were cleaned, but a release-row deletion failed: " + error.message,
            { storageResults, databaseDeleted: false, stoppedAtReleaseId: info.release.id });
        }
      }

      return res.status(200).json({
        success: true,
        verified: true,
        message: "All listed test-publish objects and eligible release/song records were deleted.",
        ...preview,
        storageResults,
        databaseDeleted: true
      });
    }

    return fail(res, 400, "Unknown action. Use preview-release, delete-release, preview-all, or delete-all.");
  } catch (error) {
    console.error("Creator deletion endpoint error:", error);
    return fail(res, 500, error.message || "Deletion operation failed.");
  }
};
