
const crypto = require('crypto');
const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand
} = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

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

  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function validKey(key) {
  return typeof key === 'string' &&
    /^__vic_sound_diagnostics__\/browser\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(wav|png)$/i.test(key);
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'POST required.' });
  }

  if (!authorized(req)) {
    return res.status(401).json({
      success: false,
      error: 'Creator authorization rejected.'
    });
  }

  const required = [
    'B2_S3_ENDPOINT',
    'B2_REGION',
    'B2_KEY_ID',
    'B2_APPLICATION_KEY',
    'B2_BUCKET_MUSIC',
    'B2_BUCKET_COVERS'
  ];

  if (required.some(name => !process.env[name])) {
    return res.status(500).json({
      success: false,
      error: 'B2 environment configuration is incomplete.'
    });
  }

  const s3 = new S3Client({
    endpoint: process.env.B2_S3_ENDPOINT,
    region: process.env.B2_REGION,
    credentials: {
      accessKeyId: process.env.B2_KEY_ID,
      secretAccessKey: process.env.B2_APPLICATION_KEY
    },
    forcePathStyle: true,
    maxAttempts: 1
  });

  try {
    const { action } = req.body || {};

    if (action === 'prepare') {
      const id = crypto.randomUUID();

      const definitions = [
        {
          asset: 'music',
          bucket: process.env.B2_BUCKET_MUSIC,
          key: `__vic_sound_diagnostics__/browser/${id}.wav`,
          contentType: 'audio/wav'
        },
        {
          asset: 'cover',
          bucket: process.env.B2_BUCKET_COVERS,
          key: `__vic_sound_diagnostics__/browser/${id}.png`,
          contentType: 'image/png'
        }
      ];

      const files = [];

      for (const file of definitions) {
        const putUrl = await getSignedUrl(
          s3,
          new PutObjectCommand({
            Bucket: file.bucket,
            Key: file.key,
            ContentType: file.contentType
          }),
          { expiresIn: 300 }
        );

        const getUrl = await getSignedUrl(
          s3,
          new GetObjectCommand({
            Bucket: file.bucket,
            Key: file.key
          }),
          { expiresIn: 300 }
        );

        files.push({
          asset: file.asset,
          key: file.key,
          contentType: file.contentType,
          putUrl,
          getUrl
        });
      }

      return res.status(200).json({
        success: true,
        files
      });
    }

    if (action === 'cleanup') {
      const keys = req.body?.keys;

      if (
        !Array.isArray(keys) ||
        keys.length > 2 ||
        keys.some(key => !validKey(key)) ||
        new Set(keys).size !== keys.length
      ) {
        return res.status(400).json({
          success: false,
          error: 'Invalid diagnostic cleanup request.'
        });
      }

      const results = [];

      for (const key of keys) {
        const bucket = key.endsWith('.wav')
          ? process.env.B2_BUCKET_MUSIC
          : process.env.B2_BUCKET_COVERS;

        try {
          await s3.send(new DeleteObjectCommand({
            Bucket: bucket,
            Key: key
          }));

          results.push({
            key,
            status: 'PASS'
          });
        } catch (error) {
          results.push({
            key,
            status: 'FAIL',
            code: error?.name || 'UNKNOWN',
            httpStatus: error?.$metadata?.httpStatusCode || null
          });
        }
      }

      return res.status(200).json({
        success: results.every(item => item.status === 'PASS'),
        cleanup: results
      });
    }

    return res.status(400).json({
      success: false,
      error: 'Unknown diagnostic action.'
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error?.name || 'Diagnostic error',
      httpStatus: error?.$metadata?.httpStatusCode || null,
      message: String(error?.message || '').slice(0, 250)
    });
  } finally {
    s3.destroy();
  }
};
