// api/idrive-lab-storage.js
// IDrive e2 diagnostic, publishing-test, and bucket-stats endpoint.
// Protected by CREATOR_ACCESS_PASSWORD via x-creator-password header.

const {
  S3Client,
  HeadBucketCommand,
  PutObjectCommand,
  HeadObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
} = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const crypto = require("crypto");

const ENV = {
  endpoint:        process.env.IDRIVE_E2_ENDPOINT        || null,
  region:          process.env.IDRIVE_E2_REGION          || null,
  accessKeyId:     process.env.IDRIVE_E2_ACCESS_KEY_ID   || null,
  secretAccessKey: process.env.IDRIVE_E2_SECRET_ACCESS_KEY || null,
  bucketMusic:     process.env.IDRIVE_E2_BUCKET_MUSIC    || null,
  bucketCovers:    process.env.IDRIVE_E2_BUCKET_COVERS   || null,
};

function missingFields() {
  var m = [];
  if (!ENV.endpoint)        m.push("IDRIVE_E2_ENDPOINT");
  if (!ENV.region)          m.push("IDRIVE_E2_REGION");
  if (!ENV.accessKeyId)     m.push("IDRIVE_E2_ACCESS_KEY_ID");
  if (!ENV.secretAccessKey) m.push("IDRIVE_E2_SECRET_ACCESS_KEY");
  if (!ENV.bucketMusic)     m.push("IDRIVE_E2_BUCKET_MUSIC");
  if (!ENV.bucketCovers)    m.push("IDRIVE_E2_BUCKET_COVERS");
  return m;
}

const s3Configured = !!(ENV.endpoint && ENV.accessKeyId && ENV.secretAccessKey);
let s3 = null;
if (s3Configured) {
  s3 = new S3Client({
    endpoint: ENV.endpoint,
    region: ENV.region || "us-east-1",
    credentials: { accessKeyId: ENV.accessKeyId, secretAccessKey: ENV.secretAccessKey },
    forcePathStyle: true,
  });
}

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

const DIAG_KEY_PATTERN = /^diagnostic\/(audio|covers)\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(wav|png)$/i;
function validDiagnosticKey(key) {
  if (typeof key !== "string") return false;
  if (key.length < 20 || key.length > 200) return false;
  if (key.startsWith("/") || key.startsWith(".")) return false;
  if (key.includes("..") || key.includes("\\")) return false;
  return DIAG_KEY_PATTERN.test(key);
}

const PUBLISH_AUDIO_EXT = ["mp3", "wav", "m4a", "aac", "ogg", "flac", "webm"];
const PUBLISH_IMAGE_EXT = ["jpg", "jpeg", "png", "webp"];
const PUBLISH_KEY_PATTERN = new RegExp(
  "^test-publish/(audio|covers)/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\\.(" +
  PUBLISH_AUDIO_EXT.concat(PUBLISH_IMAGE_EXT).join("|") + ")$", "i"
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
  if (ns === "audio" && PUBLISH_AUDIO_EXT.indexOf(ext) === -1) return false;
  if (ns === "covers" && PUBLISH_IMAGE_EXT.indexOf(ext) === -1) return false;
  return true;
}

function bucketFor(asset) {
  if (asset === "music") return ENV.bucketMusic;
  if (asset === "cover" || asset === "covers") return ENV.bucketCovers;
  return null;
}

function makeTestWav() {
  const sampleRate = 8000;
  const numSamples = Math.floor(sampleRate * 0.1);
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const s = Math.round(Math.sin(2 * Math.PI * 440 * i / sampleRate) * 0.2 * 32767);
    buf.writeInt16LE(s, 44 + i * 2);
  }
  return buf;
}
function makeTestPng() {
  return Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
}
function expectedDiagFile(asset) {
  if (asset === "music") return { bytes: makeTestWav(), contentType: "audio/wav", ext: "wav" };
  return { bytes: makeTestPng(), contentType: "image/png", ext: "png" };
}
function makeDiagKey(asset) {
  const uuid = (crypto.randomUUID && crypto.randomUUID()) || fallbackUuid();
  const ext = asset === "music" ? "wav" : "png";
  const dir = asset === "music" ? "audio" : "covers";
  return "diagnostic/" + dir + "/" + uuid + "." + ext;
}
function makePublishKey(asset, ext) {
  const uuid = (crypto.randomUUID && crypto.randomUUID()) || fallbackUuid();
  const dir = asset === "music" ? "audio" : "covers";
  return "test-publish/" + dir + "/" + uuid + "." + ext.toLowerCase();
}
function fallbackUuid() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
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

async function testBucketServerSide(bucket, asset) {
  const results = [];
  const expected = expectedDiagFile(asset);
  const key = makeDiagKey(asset);
  results.push({ stage: "setup", status: "INFO",
    detail: "bucket=" + bucket + "; key=" + key + "; size=" + expected.bytes.length + "B; contentType=" + expected.contentType });

  if (!bucket) {
    results.push({ stage: "bucket-config", status: "FAIL", detail: "Bucket env var is not set for this asset." });
    return { results, key, uploaded: false, cleanupNeeded: false };
  }
  try {
    await s3.send(new HeadBucketCommand({ Bucket: bucket }));
    results.push({ stage: "head-bucket", status: "PASS" });
  } catch (err) {
    results.push({ stage: "head-bucket", status: "FAIL", error: parseError(err) });
    return { results, key, uploaded: false, cleanupNeeded: false };
  }
  try {
    await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: expected.bytes, ContentType: expected.contentType }));
    results.push({ stage: "put-object", status: "PASS", detail: expected.bytes.length + " bytes" });
  } catch (err) {
    results.push({ stage: "put-object", status: "FAIL", error: parseError(err) });
    return { results, key, uploaded: false, cleanupNeeded: false };
  }
  try {
    const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    const sizeMatch = head.ContentLength === expected.bytes.length;
    results.push({ stage: "head-object", status: sizeMatch ? "PASS" : "WARN",
      detail: "contentLength=" + head.ContentLength + "; expected=" + expected.bytes.length + "; contentType=" + head.ContentType });
  } catch (err) {
    results.push({ stage: "head-object", status: "FAIL", error: parseError(err) });
  }
  try {
    const got = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    const chunks = [];
    for await (const chunk of got.Body) chunks.push(chunk);
    const received = Buffer.concat(chunks);
    const equal = received.equals(expected.bytes);
    results.push({ stage: "get-and-compare", status: equal ? "PASS" : "FAIL",
      detail: "received=" + received.length + "B; expected=" + expected.bytes.length + "B; byteMatch=" + equal });
  } catch (err) {
    results.push({ stage: "get-and-compare", status: "FAIL", error: parseError(err) });
  }
  let deleted = false;
  try {
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    deleted = true;
    results.push({ stage: "delete-object", status: "PASS" });
  } catch (err) {
    results.push({ stage: "delete-object", status: "FAIL", error: parseError(err) });
  }
  if (deleted) {
    try {
      await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
      results.push({ stage: "confirm-absent", status: "FAIL",
        detail: "HeadObject returned 200 after DeleteObject — object still exists." });
    } catch (err) {
      if (err.$metadata && err.$metadata.httpStatusCode === 404) results.push({ stage: "confirm-absent", status: "PASS" });
      else results.push({ stage: "confirm-absent", status: "WARN", error: parseError(err) });
    }
  } else {
    results.push({ stage: "confirm-absent", status: "SKIPPED", detail: "Delete did not complete; object state unknown." });
  }
  return { results, key, uploaded: true, cleanupNeeded: !deleted };
}

function handleConfigStatus(res) {
  let endpointHost = null;
  try { endpointHost = ENV.endpoint ? new URL(ENV.endpoint).host : null; } catch (_) {}
  const fields = [
    { name: "IDRIVE_E2_ENDPOINT",         present: !!ENV.endpoint },
    { name: "IDRIVE_E2_REGION",           present: !!ENV.region },
    { name: "IDRIVE_E2_ACCESS_KEY_ID",    present: !!ENV.accessKeyId },
    { name: "IDRIVE_E2_SECRET_ACCESS_KEY",present: !!ENV.secretAccessKey },
    { name: "IDRIVE_E2_BUCKET_MUSIC",     present: !!ENV.bucketMusic },
    { name: "IDRIVE_E2_BUCKET_COVERS",    present: !!ENV.bucketCovers },
  ];
  return res.status(200).json({
    configured: s3Configured,
    fullyConfigured: missingFields().length === 0,
    endpointHost,
    region: ENV.region || null,
    fields,
    missing: missingFields(),
    supportsPublishingTest: true,
    musicBucketName: ENV.bucketMusic ? ENV.bucketMusic : null,
    coversBucketName: ENV.bucketCovers ? ENV.bucketCovers : null,
  });
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed." }); }
  if (!creatorAuthorized(req)) return res.status(401).json({ error: "Creator authorization required." });

  const body = req.body || {};
  const action = body.action;

  if (action === "config-status") return handleConfigStatus(res);

  if (!s3Configured || !s3) {
    return res.status(500).json({ error: "IDrive e2 is not fully configured on the server.", missing: missingFields() });
  }

  try {
    switch (action) {
      case "server-test": {
        const asset = body.asset === "cover" ? "cover" : "music";
        const bucket = bucketFor(asset);
        const result = await testBucketServerSide(bucket, asset);
        return res.status(200).json(Object.assign({ asset }, result));
      }
      case "prepare": {
        const asset = body.asset === "cover" ? "cover" : "music";
        const bucket = bucketFor(asset);
        if (!bucket) return res.status(400).json({ error: "Bucket env var is not set for asset " + asset });
        const expected = expectedDiagFile(asset);
        const key = makeDiagKey(asset);
        const putUrl = await getSignedUrl(s3, new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: expected.contentType }), { expiresIn: 600 });
        const getUrl = await getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: 600 });
        return res.status(200).json({ asset, key, contentType: expected.contentType, sizeBytes: expected.bytes.length, testFileBase64: expected.bytes.toString("base64"), putUrl, getUrl });
      }
      case "verify-object": {
        const asset = body.asset === "cover" ? "cover" : "music";
        const bucket = bucketFor(asset);
        const key = body.key;
        if (!bucket) return res.status(400).json({ error: "Bucket not configured for asset " + asset });
        if (!validDiagnosticKey(key)) return res.status(400).json({ error: "Invalid object key." });
        try {
          const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
          return res.status(200).json({ exists: true, contentLength: head.ContentLength, contentType: head.ContentType, etag: head.ETag });
        } catch (err) {
          if (err.$metadata && err.$metadata.httpStatusCode === 404) return res.status(200).json({ exists: false });
          return res.status(500).json(Object.assign({ error: "HeadObject failed" }, parseError(err)));
        }
      }
      case "read-and-compare": {
        const asset = body.asset === "cover" ? "cover" : "music";
        const bucket = bucketFor(asset);
        const key = body.key;
        if (!bucket) return res.status(400).json({ error: "Bucket not configured for asset " + asset });
        if (!validDiagnosticKey(key)) return res.status(400).json({ error: "Invalid object key." });
        try {
          const got = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
          const chunks = [];
          for await (const chunk of got.Body) chunks.push(chunk);
          const received = Buffer.concat(chunks);
          const expected = expectedDiagFile(asset);
          const equal = received.equals(expected.bytes);
          return res.status(200).json({ receivedBytes: received.length, expectedBytes: expected.bytes.length, byteMatch: equal, contentType: got.ContentType });
        } catch (err) {
          if (err.$metadata && err.$metadata.httpStatusCode === 404) return res.status(200).json({ exists: false });
          return res.status(500).json(Object.assign({ error: "GetObject failed" }, parseError(err)));
        }
      }
      case "delete-object": {
        const asset = body.asset === "cover" ? "cover" : "music";
        const bucket = bucketFor(asset);
        const key = body.key;
        if (!bucket) return res.status(400).json({ error: "Bucket not configured for asset " + asset });
        if (!validDiagnosticKey(key)) return res.status(400).json({ error: "Invalid object key." });
        try {
          await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
          return res.status(200).json({ deleted: true });
        } catch (err) {
          return res.status(500).json(Object.assign({ deleted: false }, parseError(err)));
        }
      }
      case "confirm-absent": {
        const asset = body.asset === "cover" ? "cover" : "music";
        const bucket = bucketFor(asset);
        const key = body.key;
        if (!bucket) return res.status(400).json({ error: "Bucket not configured for asset " + asset });
        if (!validDiagnosticKey(key)) return res.status(400).json({ error: "Invalid object key." });
        try {
          await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
          return res.status(200).json({ absent: false });
        } catch (err) {
          if (err.$metadata && err.$metadata.httpStatusCode === 404) return res.status(200).json({ absent: true });
          return res.status(500).json(Object.assign({ error: "HeadObject failed" }, parseError(err)));
        }
      }

      case "publish-prepare": {
        const asset = body.asset === "cover" ? "cover" : "music";
        const bucket = bucketFor(asset);
        if (!bucket) return res.status(400).json({ error: "Bucket env var is not set for asset " + asset });
        const ext = String(body.ext || "").toLowerCase();
        const allowedExt = asset === "music" ? PUBLISH_AUDIO_EXT : PUBLISH_IMAGE_EXT;
        if (allowedExt.indexOf(ext) === -1) return res.status(400).json({ error: "Unsupported extension for " + asset + ": " + ext, allowedExtensions: allowedExt });
        const contentType = String(body.contentType || "").trim();
        if (!contentType || contentType.length > 120) return res.status(400).json({ error: "contentType is required." });
        const declaredSize = Number(body.sizeBytes);
        if (!Number.isFinite(declaredSize) || declaredSize <= 0 || declaredSize > 500 * 1024 * 1024) return res.status(400).json({ error: "sizeBytes must be a positive number up to 500 MB." });
        const key = makePublishKey(asset, ext);
        if (!validPublishKey(key)) return res.status(500).json({ error: "Server generated an invalid test-publish key." });
        const putUrl = await getSignedUrl(s3, new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType }), { expiresIn: 900 });
        return res.status(200).json({ asset, key, ext, contentType, sizeBytes: declaredSize, putUrl, expiresInSeconds: 900 });
      }

      case "publish-verify": {
        const asset = body.asset === "cover" ? "cover" : "music";
        const bucket = bucketFor(asset);
        const key = body.key;
        if (!bucket) return res.status(400).json({ error: "Bucket not configured for asset " + asset });
        if (!validPublishKey(key)) return res.status(400).json({ error: "Invalid test-publish key." });
        try {
          const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
          const expectedSize = Number(body.expectedSizeBytes);
          const expectedType = body.expectedContentType ? String(body.expectedContentType) : null;
          const sizeOk = Number.isFinite(expectedSize) ? head.ContentLength === expectedSize : null;
          const typeOk = expectedType ? head.ContentType === expectedType : null;
          return res.status(200).json({ exists: true, contentLength: head.ContentLength, contentType: head.ContentType, etag: head.ETag, sizeMatch: sizeOk, typeMatch: typeOk });
        } catch (err) {
          if (err.$metadata && err.$metadata.httpStatusCode === 404) return res.status(200).json({ exists: false });
          return res.status(500).json(Object.assign({ error: "HeadObject failed" }, parseError(err)));
        }
      }

      case "publish-delete": {
        const asset = body.asset === "cover" ? "cover" : "music";
        const bucket = bucketFor(asset);
        const key = body.key;
        if (!bucket) return res.status(400).json({ error: "Bucket not configured for asset " + asset });
        if (!validPublishKey(key)) return res.status(400).json({ error: "Invalid test-publish key." });
        try {
          await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
        } catch (err) {
          return res.status(500).json(Object.assign({ deleted: false, error: "DeleteObject failed" }, parseError(err)));
        }
        try {
          await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
          return res.status(200).json({ deleted: true, absent: false, warning: "DeleteObject succeeded but object still exists on HeadObject." });
        } catch (err) {
          if (err.$metadata && err.$metadata.httpStatusCode === 404) return res.status(200).json({ deleted: true, absent: true });
          return res.status(200).json({ deleted: true, absent: null, warning: "DeleteObject succeeded; HeadObject returned unexpected error.", headError: parseError(err) });
        }
      }

         // ---- Bucket stats: bounded listing so we never hammer the bucket ----
      // Counts objects and sums bytes for up to MAX_KEYS per bucket, one page at a time.
      // If the listing is truncated, reports truncated=true and "at least" totals.
      case "bucket-stats": {
        const MAX_KEYS = 1000;
        const targets = [];
        if (ENV.bucketMusic) targets.push({ asset: "music", label: "music", bucket: ENV.bucketMusic });
        if (ENV.bucketCovers) targets.push({ asset: "cover", label: "covers", bucket: ENV.bucketCovers });
        if (targets.length === 0) {
          return res.status(200).json({ ok: true, buckets: [], note: "No buckets configured." });
        }
        const out = [];
        for (const t of targets) {
          let count = 0;
          let totalBytes = 0;
          let truncated = false;
          let token = undefined;
          let pages = 0;
          try {
            do {
              const resp = await s3.send(new ListObjectsV2Command({
                Bucket: t.bucket,
                ContinuationToken: token,
                MaxKeys: Math.min(1000, MAX_KEYS - count),
              }));
              pages++;
              const contents = resp.Contents || [];
              for (const item of contents) {
                count++;
                totalBytes += Number(item.Size || 0);
              }
              if (resp.IsTruncated && resp.NextContinuationToken && count < MAX_KEYS) {
                token = resp.NextContinuationToken;
              } else {
                if (resp.IsTruncated) truncated = true;
                token = undefined;
              }
            } while (token);
            out.push({ asset: t.asset, label: t.label, bucket: t.bucket, count, totalBytes, truncated, pages });
          } catch (err) {
            out.push({ asset: t.asset, label: t.label, bucket: t.bucket, error: parseError(err) });
          }
        }
        return res.status(200).json({ ok: true, buckets: out, note: "Listing capped at " + MAX_KEYS + " objects per bucket." });
      }

      default:
        return res.status(400).json({ error: "Unknown action: " + (action || "(none)") });
    }
  } catch (err) {
    return res.status(500).json(Object.assign({ error: "Unhandled server error." }, parseError(err)));
  }
};
