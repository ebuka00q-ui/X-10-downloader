// api/idrive-lab-storage.js
//
// IDrive e2 diagnostic endpoint. Server-side test operations and
// browser presigned-URL operations. Protected by CREATOR_ACCESS_PASSWORD.
//
// This endpoint never exposes IDrive credentials. It only returns
// presigned URLs (short-lived) and diagnostic status information.

const {
  S3Client,
  HeadBucketCommand,
  PutObjectCommand,
  HeadObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const crypto = require("crypto");

// --- Environment variable resolution with fallbacks -------------------------
// The project has used more than one naming convention. We accept the
// common IDrive e2 / E2 names and record which name was found so the
// config-status action can report it accurately.
const ENV = {
  endpoint:        process.env.IDRIVE_ENDPOINT        || process.env.IDRIVE_S3_ENDPOINT || process.env.E2_ENDPOINT        || null,
  region:          process.env.IDRIVE_REGION          || process.env.E2_REGION          || "us-east-1",
  accessKeyId:     process.env.IDRIVE_ACCESS_KEY_ID   || process.env.IDRIVE_ACCESS_KEY  || process.env.E2_ACCESS_KEY_ID   || process.env.E2_ACCESS_KEY || null,
  secretAccessKey: process.env.IDRIVE_SECRET_ACCESS_KEY || process.env.IDRIVE_SECRET_KEY || process.env.E2_SECRET_ACCESS_KEY || process.env.E2_SECRET_KEY || null,
  bucketMusic:     process.env.IDRIVE_BUCKET_MUSIC    || process.env.E2_BUCKET_MUSIC    || null,
  bucketCovers:    process.env.IDRIVE_BUCKET_COVERS   || process.env.E2_BUCKET_COVERS   || null,
};

const ENV_SOURCE = {
  endpoint:        process.env.IDRIVE_ENDPOINT ? "IDRIVE_ENDPOINT"
                  : process.env.IDRIVE_S3_ENDPOINT ? "IDRIVE_S3_ENDPOINT"
                  : process.env.E2_ENDPOINT ? "E2_ENDPOINT" : null,
  accessKeyId:     process.env.IDRIVE_ACCESS_KEY_ID ? "IDRIVE_ACCESS_KEY_ID"
                  : process.env.IDRIVE_ACCESS_KEY ? "IDRIVE_ACCESS_KEY"
                  : process.env.E2_ACCESS_KEY_ID ? "E2_ACCESS_KEY_ID"
                  : process.env.E2_ACCESS_KEY ? "E2_ACCESS_KEY" : null,
  secretAccessKey: process.env.IDRIVE_SECRET_ACCESS_KEY ? "IDRIVE_SECRET_ACCESS_KEY"
                  : process.env.IDRIVE_SECRET_KEY ? "IDRIVE_SECRET_KEY"
                  : process.env.E2_SECRET_ACCESS_KEY ? "E2_SECRET_ACCESS_KEY"
                  : process.env.E2_SECRET_KEY ? "E2_SECRET_KEY" : null,
  bucketMusic:     process.env.IDRIVE_BUCKET_MUSIC ? "IDRIVE_BUCKET_MUSIC"
                  : process.env.E2_BUCKET_MUSIC ? "E2_BUCKET_MUSIC" : null,
  bucketCovers:    process.env.IDRIVE_BUCKET_COVERS ? "IDRIVE_BUCKET_COVERS"
                  : process.env.E2_BUCKET_COVERS ? "E2_BUCKET_COVERS" : null,
};

const s3Ready = !!(ENV.endpoint && ENV.accessKeyId && ENV.secretAccessKey);

let s3 = null;
if (s3Ready) {
  s3 = new S3Client({
    endpoint: ENV.endpoint,
    region: ENV.region,
    credentials: {
      accessKeyId: ENV.accessKeyId,
      secretAccessKey: ENV.secretAccessKey,
    },
    forcePathStyle: true, // required for IDrive e2 S3-compatible endpoints
  });
}

// --- Authentication ---------------------------------------------------------

function creatorAuthorized(req) {
  const expected = process.env.CREATOR_ACCESS_PASSWORD;
  const supplied = req.headers["x-creator-password"];
  if (typeof expected !== "string" || expected.length < 12) return false;
  if (typeof supplied !== "string") return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// --- Object key validation --------------------------------------------------
// The previous version rejected the diagnostic key format. The keys this
// endpoint generates are:
//   diagnostic/audio/<uuid>.wav
//   diagnostic/covers/<uuid>.png
// We accept exactly that shape and reject everything else. This prevents
// any caller (even an authenticated one) from deleting or reading
// production objects through this endpoint.

const KEY_PATTERN = /^diagnostic\/(audio|covers)\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(wav|png)$/i;

function validKey(key) {
  if (typeof key !== "string") return false;
  if (key.length < 20 || key.length > 200) return false;
  if (key.startsWith("/") || key.startsWith(".")) return false;
  if (key.includes("..") || key.includes("\\")) return false;
  return KEY_PATTERN.test(key);
}

// --- Bucket selection -------------------------------------------------------

function bucketFor(asset) {
  if (asset === "music") return ENV.bucketMusic;
  if (asset === "cover" || asset === "covers") return ENV.bucketCovers;
  return null;
}

// --- Deterministic test file generation -------------------------------------
// Both files are deterministic so the server can regenerate the exact
// bytes for comparison without needing to keep state between requests.

function makeTestWav() {
  const sampleRate = 8000;
  const duration = 0.1; // seconds
  const numSamples = Math.floor(sampleRate * duration);
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write("RIFF", 0, "ascii");
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8, "ascii");
  buffer.write("fmt ", 12, "ascii");
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);              // PCM
  buffer.writeUInt16LE(1, 22);              // mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28); // byte rate
  buffer.writeUInt16LE(2, 32);              // block align
  buffer.writeUInt16LE(16, 34);             // bits per sample
  buffer.write("data", 36, "ascii");
  buffer.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const s = Math.round(Math.sin(2 * Math.PI * 440 * i / sampleRate) * 0.2 * 32767);
    buffer.writeInt16LE(s, 44 + i * 2);
  }
  return buffer;
}

function makeTestPng() {
  // 1x1 transparent PNG.
  return Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64"
  );
}

function expectedTestFile(asset) {
  if (asset === "music") {
    return { bytes: makeTestWav(), contentType: "audio/wav", ext: "wav" };
  }
  return { bytes: makeTestPng(), contentType: "image/png", ext: "png" };
}

function makeKey(asset) {
  const uuid = (crypto.randomUUID && crypto.randomUUID()) || fallbackUuid();
  const ext = asset === "music" ? "wav" : "png";
  const dir = asset === "music" ? "audio" : "covers";
  return `diagnostic/${dir}/${uuid}.${ext}`;
}

function fallbackUuid() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// --- Error extraction -------------------------------------------------------
// We return enough information to distinguish between an SDK/HTTP error
// and a provider-side error code, without exposing credentials.

function parseError(err) {
  if (!err) return { name: "UnknownError" };
  const meta = err.$metadata || {};
  return {
    name: err.name || "Error",
    message: (err.message || String(err)).slice(0, 300),
    providerCode: err.Code || err.code || null,
    httpStatus: meta.httpStatusCode || null,
    requestId: meta.requestId || null,
  };
}

// --- Server-side bucket test ------------------------------------------------
// Full round-trip: HeadBucket → PutObject → HeadObject → GetObject + byte
// compare → DeleteObject → HeadObject(expect 404). Every stage is recorded.
// A failure does not stop unrelated stages that can still be safely run.

async function testBucketServerSide(bucket, asset) {
  const results = [];
  const expected = expectedTestFile(asset);
  const key = makeKey(asset);

  results.push({
    stage: "setup",
    status: "INFO",
    detail: `bucket=${bucket}; key=${key}; size=${expected.bytes.length}B; contentType=${expected.contentType}`,
  });

  if (!bucket) {
    results.push({ stage: "bucket-config", status: "FAIL", detail: "Bucket env var is not set for this asset." });
    return { results, key, uploaded: false, cleanupNeeded: false };
  }

  // 1. HeadBucket
  try {
    await s3.send(new HeadBucketCommand({ Bucket: bucket }));
    results.push({ stage: "head-bucket", status: "PASS" });
  } catch (err) {
    results.push({ stage: "head-bucket", status: "FAIL", error: parseError(err) });
    return { results, key, uploaded: false, cleanupNeeded: false };
  }

  // 2. PutObject
  try {
    await s3.send(new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: expected.bytes,
      ContentType: expected.contentType,
    }));
    results.push({ stage: "put-object", status: "PASS", detail: `${expected.bytes.length} bytes` });
  } catch (err) {
    results.push({ stage: "put-object", status: "FAIL", error: parseError(err) });
    return { results, key, uploaded: false, cleanupNeeded: false };
  }

  // 3. HeadObject
  try {
    const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    const sizeMatch = head.ContentLength === expected.bytes.length;
    results.push({
      stage: "head-object",
      status: sizeMatch ? "PASS" : "WARN",
      detail: `contentLength=${head.ContentLength}; expected=${expected.bytes.length}; contentType=${head.ContentType}`,
    });
  } catch (err) {
    results.push({ stage: "head-object", status: "FAIL", error: parseError(err) });
  }

  // 4. GetObject + byte compare
  try {
    const got = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    const chunks = [];
    for await (const chunk of got.Body) chunks.push(chunk);
    const received = Buffer.concat(chunks);
    const equal = received.equals(expected.bytes);
    results.push({
      stage: "get-and-compare",
      status: equal ? "PASS" : "FAIL",
      detail: `received=${received.length}B; expected=${expected.bytes.length}B; byteMatch=${equal}`,
    });
  } catch (err) {
    results.push({ stage: "get-and-compare", status: "FAIL", error: parseError(err) });
  }

  // 5. DeleteObject
  let deleted = false;
  try {
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    deleted = true;
    results.push({ stage: "delete-object", status: "PASS" });
  } catch (err) {
    results.push({ stage: "delete-object", status: "FAIL", error: parseError(err) });
  }

  // 6. Confirm absent
  if (deleted) {
    try {
      await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
      results.push({
        stage: "confirm-absent",
        status: "FAIL",
        detail: "HeadObject returned 200 after DeleteObject — object still exists.",
      });
    } catch (err) {
      if (err.$metadata && err.$metadata.httpStatusCode === 404) {
        results.push({ stage: "confirm-absent", status: "PASS" });
      } else {
        results.push({ stage: "confirm-absent", status: "WARN", error: parseError(err) });
      }
    }
  } else {
    results.push({
      stage: "confirm-absent",
      status: "SKIPPED",
      detail: "Delete did not complete; object state unknown.",
    });
  }

  return { results, key, uploaded: true, cleanupNeeded: !deleted };
}

// --- Handler ----------------------------------------------------------------

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }
  if (!creatorAuthorized(req)) {
    return res.status(401).json({ error: "Creator authorization required." });
  }
  if (!s3Ready || !s3) {
    return res.status(500).json({
      error: "IDrive e2 is not fully configured on the server.",
      configured: false,
    });
  }

  const body = req.body || {};
  const action = body.action;

  try {
    switch (action) {
      // -------- configuration status --------
      case "config-status": {
        let endpointHost = null;
        try { endpointHost = ENV.endpoint ? new URL(ENV.endpoint).host : null; } catch (_) {}
        return res.status(200).json({
          configured: true,
          endpointHost,
          endpointSource: ENV_SOURCE.endpoint,
          region: ENV.region,
          accessKeySource: ENV_SOURCE.accessKeyId,
          secretKeySource: ENV_SOURCE.secretAccessKey,
          musicBucketSource: ENV_SOURCE.bucketMusic,
          coversBucketSource: ENV_SOURCE.bucketCovers,
          musicBucketPresent: !!ENV.bucketMusic,
          coversBucketPresent: !!ENV.bucketCovers,
        });
      }

      // -------- server-side round-trip --------
      case "server-test": {
        const asset = body.asset === "cover" ? "cover" : "music";
        const bucket = bucketFor(asset);
        const result = await testBucketServerSide(bucket, asset);
        return res.status(200).json({ asset, ...result });
      }

      // -------- prepare presigned URLs + test file --------
      case "prepare": {
        const asset = body.asset === "cover" ? "cover" : "music";
        const bucket = bucketFor(asset);
        if (!bucket) {
          return res.status(400).json({ error: "Bucket env var is not set for asset " + asset });
        }
        const expected = expectedTestFile(asset);
        const key = makeKey(asset);
        const putUrl = await getSignedUrl(
          s3,
          new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            ContentType: expected.contentType,
          }),
          { expiresIn: 600 }
        );
        const getUrl = await getSignedUrl(
          s3,
          new GetObjectCommand({ Bucket: bucket, Key: key }),
          { expiresIn: 600 }
        );
        return res.status(200).json({
          asset,
          key,
          contentType: expected.contentType,
          sizeBytes: expected.bytes.length,
          testFileBase64: expected.bytes.toString("base64"),
          putUrl,
          getUrl,
        });
      }

      // -------- verify object exists --------
      case "verify-object": {
        const asset = body.asset === "cover" ? "cover" : "music";
        const bucket = bucketFor(asset);
        const key = body.key;
        if (!bucket) return res.status(400).json({ error: "Bucket not configured for asset " + asset });
        if (!validKey(key)) return res.status(400).json({ error: "Invalid object key." });
        try {
          const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
          return res.status(200).json({
            exists: true,
            contentLength: head.ContentLength,
            contentType: head.ContentType,
            etag: head.ETag,
          });
        } catch (err) {
          if (err.$metadata && err.$metadata.httpStatusCode === 404) {
            return res.status(200).json({ exists: false });
          }
          return res.status(500).json({ error: "HeadObject failed", ...parseError(err) });
        }
      }

      // -------- server reads object and compares bytes --------
      case "read-and-compare": {
        const asset = body.asset === "cover" ? "cover" : "music";
        const bucket = bucketFor(asset);
        const key = body.key;
        if (!bucket) return res.status(400).json({ error: "Bucket not configured for asset " + asset });
        if (!validKey(key)) return res.status(400).json({ error: "Invalid object key." });
        try {
          const got = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
          const chunks = [];
          for await (const chunk of got.Body) chunks.push(chunk);
          const received = Buffer.concat(chunks);
          const expected = expectedTestFile(asset);
          const equal = received.equals(expected.bytes);
          return res.status(200).json({
            receivedBytes: received.length,
            expectedBytes: expected.bytes.length,
            byteMatch: equal,
            contentType: got.ContentType,
          });
        } catch (err) {
          if (err.$metadata && err.$metadata.httpStatusCode === 404) {
            return res.status(200).json({ exists: false });
          }
          return res.status(500).json({ error: "GetObject failed", ...parseError(err) });
        }
      }

      // -------- delete object --------
      case "delete-object": {
        const asset = body.asset === "cover" ? "cover" : "music";
        const bucket = bucketFor(asset);
        const key = body.key;
        if (!bucket) return res.status(400).json({ error: "Bucket not configured for asset " + asset });
        if (!validKey(key)) return res.status(400).json({ error: "Invalid object key." });
        try {
          await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
          return res.status(200).json({ deleted: true });
        } catch (err) {
          return res.status(500).json({ deleted: false, ...parseError(err) });
        }
      }

      // -------- confirm object no longer exists --------
      case "confirm-absent": {
        const asset = body.asset === "cover" ? "cover" : "music";
        const bucket = bucketFor(asset);
        const key = body.key;
        if (!bucket) return res.status(400).json({ error: "Bucket not configured for asset " + asset });
        if (!validKey(key)) return res.status(400).json({ error: "Invalid object key." });
        try {
          await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
          return res.status(200).json({ absent: false });
        } catch (err) {
          if (err.$metadata && err.$metadata.httpStatusCode === 404) {
            return res.status(200).json({ absent: true });
          }
          return res.status(500).json({ error: "HeadObject failed", ...parseError(err) });
        }
      }

      default:
        return res.status(400).json({ error: "Unknown action: " + (action || "(none)") });
    }
  } catch (err) {
    return res.status(500).json({ error: "Unhandled server error.", ...parseError(err) });
  }
};
