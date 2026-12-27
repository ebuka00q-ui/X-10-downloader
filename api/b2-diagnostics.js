
const crypto = require('crypto');

const {
  S3Client,
  HeadBucketCommand,
  PutObjectCommand,
  HeadObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand
} = require('@aws-sdk/client-s3');

function authorized(req) {
  const expected = process.env.CREATOR_ACCESS_PASSWORD;
  const supplied = req.headers['x-creator-password'];

  if (
    typeof expected !== 'string' ||
    expected.length < 12 ||
    typeof supplied !== 'string'
  ) return false;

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
      'UNKNOWN_ERROR',
    httpStatus: error?.$metadata?.httpStatusCode || 0,
    requestId: error?.$metadata?.requestId || null,
    message: String(error?.message || 'Unknown error')
      .slice(0, 300)
  };
}

function record(name, status, details = {}) {
  return {
    test: name,
    status,
    ...details
  };
}

function validateEnvironment() {
  const required = [
    'B2_S3_ENDPOINT',
    'B2_REGION',
    'B2_KEY_ID',
    'B2_APPLICATION_KEY',
    'B2_BUCKET_MUSIC',
    'B2_BUCKET_COVERS'
  ];

  const missing = required.filter(
    name => !process.env[name]
  );

  let endpointValid = false;
  let endpointHost = null;

  try {
    const endpoint = new URL(process.env.B2_S3_ENDPOINT);
    endpointValid =
      endpoint.protocol === 'https:' &&
      Boolean(endpoint.hostname);

    endpointHost = endpoint.hostname;
  } catch (_) {}

  return {
    missing,
    endpointValid,
    endpointHost,
    regionPresent: Boolean(process.env.B2_REGION),
    keyIdPresent: Boolean(process.env.B2_KEY_ID),
    applicationKeyPresent: Boolean(
      process.env.B2_APPLICATION_KEY
    ),
    musicBucketPresent: Boolean(
      process.env.B2_BUCKET_MUSIC
    ),
    coversBucketPresent: Boolean(
      process.env.B2_BUCKET_COVERS
    )
  };
}

async function testBucket(s3, bucket, label) {
  const results = [];
  const key =
    `__vic_sound_diagnostics__/${crypto.randomUUID()}.txt`;

  const testContent = Buffer.from(
    `VIC-SOUND B2 diagnostic test\n` +
    `Test ID: ${crypto.randomUUID()}\n` +
    `Created: ${new Date().toISOString()}\n`,
    'utf8'
  );

  let uploaded = false;
  let cleanupAttempted = false;

  // 1. Check bucket accessibility.
  try {
    const result = await s3.send(
      new HeadBucketCommand({ Bucket: bucket })
    );

    results.push(record('HEAD BUCKET', 'PASS', {
      httpStatus: result.$metadata?.httpStatusCode || 200
    }));
  } catch (error) {
    results.push(record('HEAD BUCKET', 'FAIL', {
      error: safeError(error),
      note: 'Continuing with object-operation tests.'
    }));
  }

  // 2. Test actual upload permission.
  try {
    const result = await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: testContent,
        ContentType: 'text/plain',
        ContentLength: testContent.length
      })
    );

    uploaded = true;

    results.push(record('PUT OBJECT', 'PASS', {
      httpStatus: result.$metadata?.httpStatusCode || 200,
      objectKey: key,
      bytesUploaded: testContent.length
    }));
  } catch (error) {
    results.push(record('PUT OBJECT', 'FAIL', {
      error: safeError(error)
    }));
  }

  // 3. Verify object metadata.
  if (uploaded) {
    try {
      const result = await s3.send(
        new HeadObjectCommand({
          Bucket: bucket,
          Key: key
        })
      );

      results.push(record('HEAD OBJECT', 'PASS', {
        httpStatus: result.$metadata?.httpStatusCode || 200,
        contentLength: result.ContentLength,
        contentType: result.ContentType,
        sizeMatches:
          Number(result.ContentLength) === testContent.length
      }));
    } catch (error) {
      results.push(record('HEAD OBJECT', 'FAIL', {
        error: safeError(error)
      }));
    }

    // 4. Test actual read permission.
    try {
      const result = await s3.send(
        new GetObjectCommand({
          Bucket: bucket,
          Key: key
        })
      );

      const received = Buffer.from(
        await result.Body.transformToByteArray()
      );

      const matches = received.equals(testContent);

      results.push(record(
        'GET OBJECT',
        matches ? 'PASS' : 'FAIL',
        {
          bytesReceived: received.length,
          contentMatches: matches
        }
      ));
    } catch (error) {
      results.push(record('GET OBJECT', 'FAIL', {
        error: safeError(error)
      }));
    }

    // 5. Always attempt cleanup of the test object.
    try {
      cleanupAttempted = true;

      const result = await s3.send(
        new DeleteObjectCommand({
          Bucket: bucket,
          Key: key
        })
      );

      results.push(record('DELETE OBJECT', 'PASS', {
        httpStatus: result.$metadata?.httpStatusCode || 200,
        objectKey: key
      }));
    } catch (error) {
      results.push(record('DELETE OBJECT', 'FAIL', {
        error: safeError(error),
        warning: 'Temporary test object may remain in the bucket.',
        objectKey: key
      }));
    }
  } else {
    results.push(record('HEAD OBJECT', 'SKIPPED'));
    results.push(record('GET OBJECT', 'SKIPPED'));
    results.push(record('DELETE OBJECT', 'SKIPPED', {
      note: 'No test object was uploaded.'
    }));
  }

  const failed = results.some(
    item => item.status === 'FAIL'
  );

  return {
    bucketLabel: label,
    bucketName: bucket,
    objectKey: uploaded ? key : null,
    cleanupAttempted,
    overall: failed ? 'FAIL' : 'PASS',
    tests: results
  };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({
      success: false,
      error: 'POST required.'
    });
  }

  if (!authorized(req)) {
    return res.status(401).json({
      success: false,
      error: 'Creator authorization required.'
    });
  }

  const environment = validateEnvironment();

  if (environment.missing.length) {
    return res.status(500).json({
      success: false,
      stage: 'ENVIRONMENT',
      environment
    });
  }

  if (!environment.endpointValid) {
    return res.status(500).json({
      success: false,
      stage: 'ENDPOINT_CONFIGURATION',
      environment
    });
  }

  let s3;

  try {
    s3 = new S3Client({
      endpoint: process.env.B2_S3_ENDPOINT,
      region: process.env.B2_REGION,
      credentials: {
        accessKeyId: process.env.B2_KEY_ID,
        secretAccessKey: process.env.B2_APPLICATION_KEY
      },
      forcePathStyle: true,
      maxAttempts: 1
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      stage: 'S3_CLIENT_INITIALIZATION',
      error: safeError(error)
    });
  }

  const report = {
    success: true,
    diagnostic: 'VIC-SOUND BACKBLAZE B2',
    timestamp: new Date().toISOString(),
    environment,
    buckets: []
  };

  try {
    report.buckets.push(
      await testBucket(
        s3,
        process.env.B2_BUCKET_MUSIC,
        'MUSIC'
      )
    );

    report.buckets.push(
      await testBucket(
        s3,
        process.env.B2_BUCKET_COVERS,
        'COVERS'
      )
    );

    report.overall = report.buckets.every(
      bucket => bucket.overall === 'PASS'
    ) ? 'PASS' : 'FAIL';

    return res.status(200).json(report);

  } catch (error) {
    console.error(
      'B2 diagnostic unexpected error:',
      error?.name,
      error?.$metadata?.httpStatusCode
    );

    return res.status(500).json({
      success: false,
      stage: 'DIAGNOSTIC_EXECUTION',
      error: safeError(error),
      partialReport: report
    });
  } finally {
    if (s3) s3.destroy();
  }
};
