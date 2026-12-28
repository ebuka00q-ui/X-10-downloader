
const crypto = require("crypto");

const {
  S3Client,
  HeadBucketCommand,
  PutObjectCommand,
  HeadObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand
} = require("@aws-sdk/client-s3");

const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

const MAX_SIZE = {
  audio: 100 * 1024 * 1024,
  cover: 10 * 1024 * 1024
};

const MIME_TYPES = {
  audio: [
    "audio/mpeg",
    "audio/mp4",
    "audio/aac",
    "audio/wav",
    "audio/x-wav",
    "audio/flac",
    "audio/ogg",
    "audio/webm"
  ],
  cover: [
    "image/jpeg",
    "image/png",
    "image/webp"
  ]
};

function creatorAuthorized(req) {
  const expected = process.env.CREATOR_ACCESS_PASSWORD;
  const supplied = req.headers["x-creator-password"];

  if (
    typeof expected !== "string" ||
    expected.length < 12 ||
    typeof supplied !== "string"
  ) {
    return false;
  }

  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);

  return a.length === b.length &&
    crypto.timingSafeEqual(a, b);
}

function safeError(error) {
  return {
    code: error?.Code ||
      error?.code ||
      error?.name ||
      "UNKNOWN",
    message: String(
      error?.message || "Unknown storage error."
    ).slice(0, 700),
    httpStatus:
      error?.$metadata?.httpStatusCode ||
      error?.statusCode ||
      error?.status ||
      null,
    requestId:
      error?.$metadata?.requestId || null
  };
}

function getConfig() {
  const endpoint = process.env.IDRIVE_E2_ENDPOINT?.trim();
  const region = process.env.IDRIVE_E2_REGION?.trim();
  const accessKeyId =
    process.env.IDRIVE_E2_ACCESS_KEY_ID?.trim();
  const secretAccessKey =
    process.env.IDRIVE_E2_SECRET_ACCESS_KEY?.trim();
  const musicBucket =
    process.env.IDRIVE_E2_BUCKET_MUSIC?.trim();
  const coversBucket =
    process.env.IDRIVE_E2_BUCKET_COVERS?.trim();

  const missing = [];

  if (!endpoint) missing.push("IDRIVE_E2_ENDPOINT");
  if (!region) missing.push("IDRIVE_E2_REGION");
  if (!accessKeyId) missing.push("IDRIVE_E2_ACCESS_KEY_ID");
  if (!secretAccessKey) missing.push("IDRIVE_E2_SECRET_ACCESS_KEY");
  if (!musicBucket) missing.push("IDRIVE_E2_BUCKET_MUSIC");
  if (!coversBucket) missing.push("IDRIVE_E2_BUCKET_COVERS");

  let parsedEndpoint = null;
  let endpointError = null;

  if (endpoint) {
    try {
      parsedEndpoint = new URL(endpoint);

      if (
        parsedEndpoint.protocol !== "https:" ||
        !parsedEndpoint.hostname
      ) {
        throw new Error("IDRIVE_E2_ENDPOINT must be a valid HTTPS endpoint.");
      }
    } catch (error) {
      endpointError = error.message;
    }
  }

  return {
    endpoint,
    region,
    accessKeyId,
    secretAccessKey,
    musicBucket,
    coversBucket,
    missing,
    endpointError,
    ready: missing.length === 0 && !endpointError
  };
}

function createS3(config) {
  return new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey
    },
    forcePathStyle: true
  });
}

function getAssetDetails(asset, config) {
  if (asset === "audio") {
    return {
      bucket: config.musicBucket,
      prefix: "diagnostic/audio/"
    };
  }

  if (asset === "cover") {
    return {
      bucket: config.coversBucket,
      prefix: "diagnostic/covers/"
    };
  }

  return null;
}

function validKey(asset, key) {
  if (typeof key !== "string") return false;

  const prefix = asset === "audio"
    ? "diagnostic/audio/"
    : asset === "cover"
      ? "diagnostic/covers/"
      : null;

  if (!prefix || !key.startsWith(prefix)) return false;

  return /^[a-z0-9-]+\/[0-9a-f-]+\.[a-z0-9]+$/i.test(key);
}

function isNotFound(error) {
  return (
    error?.name === "NotFound" ||
    error?.name === "NoSuchKey" ||
    error?.Code === "NoSuchKey" ||
    error?.$metadata?.httpStatusCode === 404
  );
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");

    return res.status(405).json({
      success: false,
      error: "Method not allowed."
    });
  }

  if (!creatorAuthorized(req)) {
    return res.status(401).json({
      success: false,
      error: "Creator password rejected or missing."
    });
  }

  const body = req.body || {};
  const action = body.action;

  if (action === "auth") {
    return res.status(200).json({
      success: true,
      authenticated: true
    });
  }

  const config = getConfig();

  if (action === "diagnostics") {
    const environment = {
      IDRIVE_E2_ENDPOINT: Boolean(config.endpoint),
      IDRIVE_E2_REGION: Boolean(config.region),
      IDRIVE_E2_ACCESS_KEY_ID: Boolean(config.accessKeyId),
      IDRIVE_E2_SECRET_ACCESS_KEY: Boolean(config.secretAccessKey),
      IDRIVE_E2_BUCKET_MUSIC: Boolean(config.musicBucket),
      IDRIVE_E2_BUCKET_COVERS: Boolean(config.coversBucket)
    };

    const report = {
      environment,
      endpoint: config.endpoint || null,
      region: config.region || null,
      buckets: {
        music: {
          name: config.musicBucket || null,
          status: "NOT TESTED"
        },
        covers: {
          name: config.coversBucket || null,
          status: "NOT TESTED"
        }
      }
    };

    if (!config.ready) {
      report.reason = config.endpointError ||
        "Missing IDrive environment variables: " +
        config.missing.join(", ");

      return res.status(200).json({
        success: false,
        report
      });
    }

    const s3 = createS3(config);

    try {
      const checks = await Promise.all([
        (async () => {
          try {
            await s3.send(
              new HeadBucketCommand({
                Bucket: config.musicBucket
              })
            );

            return {
              status: "PASS",
              name: config.musicBucket
            };
          } catch (error) {
            return {
              status: "FAIL",
              name: config.musicBucket,
              error: safeError(error)
            };
          }
        })(),

        (async () => {
          try {
            await s3.send(
              new HeadBucketCommand({
                Bucket: config.coversBucket
              })
            );

            return {
              status: "PASS",
              name: config.coversBucket
            };
          } catch (error) {
            return {
              status: "FAIL",
              name: config.coversBucket,
              error: safeError(error)
            };
          }
        })()
      ]);

      report.buckets.music = checks[0];
      report.buckets.covers = checks[1];

      const passed = checks.every(
        item => item.status === "PASS"
      );

      return res.status(200).json({
        success: passed,
        checkedAt: new Date().toISOString(),
        report,
        reason: passed
          ? "IDrive authenticated and both buckets responded."
          : "One or both bucket checks failed. Inspect the provider error details."
      });
    } catch (error) {
      return res.status(502).json({
        success: false,
        report,
        reason: "IDrive diagnostic request failed.",
        error: safeError(error)
      });
    } finally {
      s3.destroy();
    }
  }

  if (!config.ready) {
    return res.status(500).json({
      success: false,
      error: "IDrive configuration is incomplete or invalid.",
      missing: config.missing,
      endpointError: config.endpointError || null
    });
  }

  const s3 = createS3(config);

  try {
    if (action === "create-upload-url") {
      const { asset, contentType, size } = body;
      const details = getAssetDetails(asset, config);

      if (!details) {
        return res.status(400).json({
          success: false,
          error: "Asset must be audio or cover."
        });
      }

      if (!MIME_TYPES[asset].includes(contentType)) {
        return res.status(400).json({
          success: false,
          error: "Unsupported content type for " + asset + ".",
          receivedContentType: contentType || null
        });
      }

      if (
        !Number.isSafeInteger(size) ||
        size < 1 ||
        size > MAX_SIZE[asset]
      ) {
        return res.status(400).json({
          success: false,
          error: "File size is invalid or exceeds the allowed limit.",
          maximumBytes: MAX_SIZE[asset]
        });
      }

      const extension = {
        "audio/mpeg": "mp3",
        "audio/mp4": "m4a",
        "audio/aac": "aac",
        "audio/wav": "wav",
        "audio/x-wav": "wav",
        "audio/flac": "flac",
        "audio/ogg": "ogg",
        "audio/webm": "webm",
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp"
      }[contentType];

      const key =
        details.prefix +
        crypto.randomUUID() +
        "." + extension;

      const command = new PutObjectCommand({
        Bucket: details.bucket,
        Key: key,
        ContentType: contentType,
        CacheControl: "private, no-store"
      });

      const uploadUrl = await getSignedUrl(
        s3,
        command,
        { expiresIn: 300 }
      );

      return res.status(200).json({
        success: true,
        uploadUrl,
        key,
        bucket: details.bucket,
        asset,
        contentType,
        expiresIn: 300,
        maxFileSizeBytes: MAX_SIZE[asset]
      });
    }

    if (action === "verify-upload") {
      const { asset, key, contentType } = body;
      const details = getAssetDetails(asset, config);

      if (!details || !validKey(asset, key)) {
        return res.status(400).json({
          success: false,
          error: "Invalid asset or diagnostic object key."
        });
      }

      if (!MIME_TYPES[asset].includes(contentType)) {
        return res.status(400).json({
          success: false,
          error: "Unsupported content type."
        });
      }

      const uploaded = await s3.send(
        new HeadObjectCommand({
          Bucket: details.bucket,
          Key: key
        })
      );

      const contentLength = Number(uploaded.ContentLength);
      const actualType = uploaded.ContentType || "";

      if (
        !Number.isSafeInteger(contentLength) ||
        contentLength < 1 ||
        contentLength > MAX_SIZE[asset]
      ) {
        return res.status(400).json({
          success: false,
          verified: false,
          error: "Object size is invalid or exceeds the allowed limit.",
          contentLength
        });
      }

      if (actualType !== contentType) {
        return res.status(400).json({
          success: false,
          verified: false,
          error: "Stored Content-Type does not match the upload.",
          expectedContentType: contentType,
          actualContentType: actualType
        });
      }

      return res.status(200).json({
        success: true,
        verified: true,
        asset,
        key,
        bucket: details.bucket,
        contentLength,
        contentType: actualType
      });
    }

    if (action === "get-download-url") {
      const { asset, key } = body;
      const details = getAssetDetails(asset, config);

      if (!details || !validKey(asset, key)) {
        return res.status(400).json({
          success: false,
          error: "Invalid asset or diagnostic object key."
        });
      }

      const downloadUrl = await getSignedUrl(
        s3,
        new GetObjectCommand({
          Bucket: details.bucket,
          Key: key
        }),
        { expiresIn: 300 }
      );

      return res.status(200).json({
        success: true,
        downloadUrl,
        bucket: details.bucket,
        key,
        expiresIn: 300
      });
    }

    if (action === "delete-object") {
      const { asset, key } = body;
      const details = getAssetDetails(asset, config);

      if (!details || !validKey(asset, key)) {
        return res.status(400).json({
          success: false,
          error: "Invalid asset or diagnostic object key."
        });
      }

      await s3.send(
        new DeleteObjectCommand({
          Bucket: details.bucket,
          Key: key
        })
      );

      try {
        await s3.send(
          new HeadObjectCommand({
            Bucket: details.bucket,
            Key: key
          })
        );

        return res.status(502).json({
          success: false,
          deleted: false,
          error: "Delete request returned, but the object still exists."
        });
      } catch (error) {
        if (isNotFound(error)) {
          return res.status(200).json({
            success: true,
            deleted: true,
            asset,
            bucket: details.bucket,
            key
          });
        }

        throw error;
      }
    }

    return res.status(400).json({
      success: false,
      error: "Unknown IDrive storage action.",
      receivedAction: action || null
    });

  } catch (error) {
    console.error(
      "IDrive diagnostic storage error:",
      safeError(error)
    );

    return res.status(502).json({
      success: false,
      error: "IDrive storage request failed.",
      provider: safeError(error)
    });
  } finally {
    s3.destroy();
  }
};
