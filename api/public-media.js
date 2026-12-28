
const { createClient } = require("@supabase/supabase-js");
const {
  S3Client,
  GetObjectCommand,
  HeadObjectCommand
} = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

const EXPIRES_IN = 300;

const AUDIO_EXTENSIONS = [
  "mp3", "wav", "m4a", "aac", "ogg", "flac", "webm"
];

const IMAGE_EXTENSIONS = [
  "jpg", "jpeg", "png", "webp"
];

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validSongId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function validUUID(value) {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

function validStorageKey(key, asset) {
  if (typeof key !== "string") return false;
  if (key.length < 20 || key.length > 300) return false;
  if (key.startsWith("/") || key.startsWith(".")) return false;
  if (key.includes("..") || key.includes("\\")) return false;

  const match = key.match(
    /^test-publish\/(audio|covers)\/[a-f0-9-]+\.([a-z0-9]+)$/i
  );

  if (!match) return false;

  const namespace = match[1].toLowerCase();
  const extension = match[2].toLowerCase();

  if (namespace === "audio") {
    return asset === "audio" &&
      AUDIO_EXTENSIONS.includes(extension);
  }

  if (namespace === "covers") {
    return asset !== "audio" &&
      IMAGE_EXTENSIONS.includes(extension);
  }

  return false;
}

function getConfiguration() {
  const required = [
    "SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "IDRIVE_E2_ENDPOINT",
    "IDRIVE_E2_ACCESS_KEY_ID",
    "IDRIVE_E2_SECRET_ACCESS_KEY",
    "IDRIVE_E2_BUCKET_MUSIC",
    "IDRIVE_E2_BUCKET_COVERS"
  ];

  const missing = required.filter(
    name => !process.env[name]
  );

  if (missing.length) {
    return { error: missing };
  }

  return {
    supabase: createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false
        }
      }
    ),

    s3: new S3Client({
      endpoint: process.env.IDRIVE_E2_ENDPOINT,
      region: process.env.IDRIVE_E2_REGION || "us-east-1",
      credentials: {
        accessKeyId: process.env.IDRIVE_E2_ACCESS_KEY_ID,
        secretAccessKey: process.env.IDRIVE_E2_SECRET_ACCESS_KEY
      },
      forcePathStyle: true
    }),

    musicBucket: process.env.IDRIVE_E2_BUCKET_MUSIC,
    coversBucket: process.env.IDRIVE_E2_BUCKET_COVERS
  };
}

function failure(res, status, error, code) {
  return res.status(status).json({
    success: false,
    error,
    code
  });
}

async function getPublishedRelease(supabase, releaseId) {
  const { data, error } = await supabase
    .from("releases")
    .select("id, status, cover_storage_key")
    .eq("id", releaseId)
    .maybeSingle();

  if (error) {
    throw new Error("DATABASE_RELEASE_LOOKUP_FAILED");
  }

  if (!data) return { missing: true };

  if (data.status !== "published") {
    return { unpublished: true };
  }

  return { release: data };
}

async function getPublishedSong(supabase, songId) {
  const { data, error } = await supabase
    .from("songs")
    .select(
      "id, status, release_id, audio_storage_key, cover_storage_key"
    )
    .eq("id", songId)
    .maybeSingle();

  if (error) {
    throw new Error("DATABASE_SONG_LOOKUP_FAILED");
  }

  if (!data) return { missing: true };

  if (data.status !== "published") {
    return { unpublished: true };
  }

  if (data.release_id) {
    const parent = await getPublishedRelease(
      supabase,
      data.release_id
    );

    if (parent.missing || parent.unpublished) {
      return { parentUnavailable: true };
    }
  }

  return { song: data };
}

async function createMediaUrl(config, asset, key) {
  const bucket = asset === "audio"
    ? config.musicBucket
    : config.coversBucket;

  // Confirm the object exists before issuing its signed URL.
  let head;

  try {
    head = await config.s3.send(
      new HeadObjectCommand({
        Bucket: bucket,
        Key: key
      })
    );
  } catch (error) {
    const status = error?.$metadata?.httpStatusCode;

    if (status === 404 || error?.name === "NotFound") {
      return { missing: true };
    }

    throw new Error("IDRIVE_OBJECT_CHECK_FAILED");
  }

  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: key
  });

  const url = await getSignedUrl(
    config.s3,
    command,
    { expiresIn: EXPIRES_IN }
  );

  return {
    url,
    contentType: head.ContentType || null,
    byteLength: head.ContentLength ?? null
  };
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");

    return failure(
      res,
      405,
      "Method not allowed.",
      "METHOD_NOT_ALLOWED"
    );
  }

  const body = req.body || {};

  const asset = body.asset;

  if (![
    "audio",
    "song-cover",
    "release-cover"
  ].includes(asset)) {
    return failure(
      res,
      400,
      "Invalid asset type.",
      "INVALID_ASSET"
    );
  }

  const config = getConfiguration();

  if (config.error) {
    console.error(
      "Public media configuration is incomplete:",
      config.error
    );

    return failure(
      res,
      500,
      "The public media service is not configured.",
      "SERVICE_NOT_CONFIGURED"
    );
  }

  try {
    let key;

    if (asset === "release-cover") {
      if (!validUUID(body.releaseId)) {
        return failure(
          res,
          400,
          "A valid release ID is required.",
          "INVALID_RELEASE_ID"
        );
      }

      const result = await getPublishedRelease(
        config.supabase,
        body.releaseId
      );

      if (result.missing) {
        return failure(
          res,
          404,
          "Release not found.",
          "RELEASE_NOT_FOUND"
        );
      }

      if (result.unpublished) {
        return failure(
          res,
          403,
          "Release is not published.",
          "NOT_PUBLISHED"
        );
      }

      key = result.release.cover_storage_key;

    } else {
      const songId = validSongId(body.songId);

      if (!songId) {
        return failure(
          res,
          400,
          "A valid song ID is required.",
          "INVALID_SONG_ID"
        );
      }

      const result = await getPublishedSong(
        config.supabase,
        songId
      );

      if (result.missing) {
        return failure(
          res,
          404,
          "Song not found.",
          "SONG_NOT_FOUND"
        );
      }

      if (result.unpublished) {
        return failure(
          res,
          403,
          "song is not published",
          "NOT_PUBLISHED"
        );
      }

      if (result.parentUnavailable) {
        return failure(
          res,
          403,
          "The song's release is not published.",
          "PARENT_NOT_PUBLISHED"
        );
      }

      key = asset === "audio"
        ? result.song.audio_storage_key
        : result.song.cover_storage_key;
    }

    if (!key) {
      return failure(
        res,
        404,
        "The requested media file is not available.",
        "MEDIA_KEY_MISSING"
      );
    }

    if (!validStorageKey(key, asset === "audio" ? "audio" : "cover")) {
      console.error("Public media rejected an invalid storage key.");

      return failure(
        res,
        500,
        "The media storage reference is invalid.",
        "INVALID_STORAGE_KEY"
      );
    }

    const media = await createMediaUrl(
      config,
      asset === "audio" ? "audio" : "cover",
      key
    );

    if (media.missing) {
      return failure(
        res,
        404,
        "The media file was not found in storage.",
        "OBJECT_NOT_FOUND"
      );
    }

    return res.status(200).json({
      success: true,
      asset,
      url: media.url,
      expiresInSeconds: EXPIRES_IN,
      expiresAt: new Date(
        Date.now() + EXPIRES_IN * 1000
      ).toISOString(),
      contentType: media.contentType,
      byteLength: media.byteLength
    });

  } catch (error) {
    // Never log storage keys, credentials or signed URLs.
    console.error(
      "Public media request failed:",
      error.message
    );

    if (
      error.message === "DATABASE_SONG_LOOKUP_FAILED" ||
      error.message === "DATABASE_RELEASE_LOOKUP_FAILED"
    ) {
      return failure(
        res,
        500,
        "Unable to verify publication status.",
        "DATABASE_ERROR"
      );
    }

    if (error.message === "IDRIVE_OBJECT_CHECK_FAILED") {
      return failure(
        res,
        502,
        "Unable to verify the media file in storage.",
        "STORAGE_CHECK_FAILED"
      );
    }

    return failure(
      res,
      500,
      "The public media service encountered an error.",
      "INTERNAL_ERROR"
    );
  }
};
