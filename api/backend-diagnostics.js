
const { createClient } = require('@supabase/supabase-js');

const {
  S3Client,
  HeadBucketCommand
} = require('@aws-sdk/client-s3');

const crypto = require('crypto');

function creatorPasswordStatus(req) {
  const expected = process.env.CREATOR_ACCESS_PASSWORD;
  const supplied = req.headers['x-creator-password'];

  if (typeof expected !== 'string' || expected.length < 12) {
    return 'NOT CONFIGURED';
  }

  if (typeof supplied !== 'string' || !supplied) {
    return 'NOT TESTED';
  }

  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);

  if (a.length !== b.length) return 'REJECTED';

  return crypto.timingSafeEqual(a, b)
    ? 'ACCEPTED'
    : 'REJECTED';
}

function safeError(error) {
  return {
    code: error?.code || error?.name || 'UNKNOWN',
    message: String(error?.message || 'Unknown error').slice(0, 350),
    status: error?.status || error?.statusCode ||
      error?.$metadata?.httpStatusCode || null
  };
}

async function checkTable(supabase, table, columns) {
  try {
    const { error } = await supabase
      .from(table)
      .select(columns)
      .limit(1);

    if (error) {
      return {
        status: 'FAIL',
        error: safeError(error)
      };
    }

    return { status: 'PASS' };
  } catch (error) {
    return {
      status: 'FAIL',
      error: safeError(error)
    };
  }
}

async function checkBucket(s3, bucket) {
  try {
    await s3.send(
      new HeadBucketCommand({ Bucket: bucket })
    );

    return { status: 'PASS' };
  } catch (error) {
    return {
      status: 'FAIL',
      error: safeError(error)
    };
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');

    return res.status(405).json({
      success: false,
      message: 'Use GET.'
    });
  }

  const report = {
    success: false,
    checkedAt: new Date().toISOString(),

    vercel: {
      status: 'PASS',
      environment: process.env.VERCEL_ENV || 'unknown',
      deployment: process.env.VERCEL_URL || 'unknown'
    },

    environment: {
      supabaseUrl: Boolean(process.env.SUPABASE_URL),
      supabaseServiceRoleKey: Boolean(
        process.env.SUPABASE_SERVICE_ROLE_KEY
      ),
      groqApiKey: Boolean(process.env.GROQ_API_KEY),
      cartesiaApiKey: Boolean(process.env.CARTESIA_API_KEY),
      cartesiaVoiceId: Boolean(process.env.CARTESIA_VOICE_ID),
      creatorPassword: Boolean(process.env.CREATOR_ACCESS_PASSWORD),
      b2Endpoint: Boolean(process.env.B2_S3_ENDPOINT),
      b2Region: Boolean(process.env.B2_REGION),
      b2MusicBucket: Boolean(process.env.B2_BUCKET_MUSIC),
      b2CoversBucket: Boolean(process.env.B2_BUCKET_COVERS),
      b2KeyId: Boolean(process.env.B2_KEY_ID),
      b2ApplicationKey: Boolean(process.env.B2_APPLICATION_KEY)
    },

    creatorAuthentication: creatorPasswordStatus(req),

    supabase: {
      connection: 'NOT TESTED',
      tables: {}
    },

    backblaze: {
      connection: 'NOT TESTED',
      musicBucket: 'NOT TESTED',
      coversBucket: 'NOT TESTED'
    }
  };

  // SUPABASE CHECKS

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    report.supabase.connection = 'MISSING CONFIGURATION';
  } else {
    try {
      const parsed = new URL(supabaseUrl);

      if (
        parsed.protocol !== 'https:' ||
        !parsed.hostname.endsWith('.supabase.co')
      ) {
        throw new Error('Invalid Supabase HTTPS project URL.');
      }

      report.supabase.host = parsed.hostname;

      const supabase = createClient(
        supabaseUrl,
        supabaseKey,
        {
          auth: {
            persistSession: false,
            autoRefreshToken: false
          }
        }
      );

      const connectionTest = await fetch(
        `${parsed.origin}/auth/v1/health`,
        {
          method: 'GET',
          headers: { apikey: supabaseKey },
          signal: AbortSignal.timeout(10000)
        }
      );

      report.supabase.httpStatus = connectionTest.status;

      if (connectionTest.ok) {
        report.supabase.connection = 'PASS';
      } else {
        report.supabase.connection = 'HTTP ERROR';
      }

      // Check the exact columns used by the current APIs.
      // These are read-only queries. No records are changed.

      const tableResults = await Promise.all([
        checkTable(
          supabase,
          'dj_configuration',
          'id,is_active,voice_provider,voice_model,voice_settings'
        ),
        checkTable(
          supabase,
          'releases',
          'id,title,artist,status,created_at,cover_storage_key,published_at'
        ),
        checkTable(
          supabase,
          'songs',
          'id,title,artist,status,release_id,created_at,audio_storage_key,cover_storage_key'
        )
      ]);

      report.supabase.tables = {
        dj_configuration: tableResults[0],
        releases: tableResults[1],
        songs: tableResults[2]
      };

    } catch (error) {
      report.supabase.connection = 'FAILED';
      report.supabase.error = safeError(error);
    }
  }

  // BACKBLAZE B2 CHECKS

  const b2Ready = Boolean(
    process.env.B2_S3_ENDPOINT &&
    process.env.B2_REGION &&
    process.env.B2_KEY_ID &&
    process.env.B2_APPLICATION_KEY &&
    process.env.B2_BUCKET_MUSIC &&
    process.env.B2_BUCKET_COVERS
  );

  if (b2Ready) {
    try {
      const endpoint = new URL(process.env.B2_S3_ENDPOINT);

      if (endpoint.protocol !== 'https:') {
        throw new Error('B2 endpoint must use HTTPS.');
      }

      const s3 = new S3Client({
        endpoint: process.env.B2_S3_ENDPOINT,
        region: process.env.B2_REGION,
        credentials: {
          accessKeyId: process.env.B2_KEY_ID,
          secretAccessKey: process.env.B2_APPLICATION_KEY
        },
        forcePathStyle: true
      });

      const bucketResults = await Promise.all([
        checkBucket(s3, process.env.B2_BUCKET_MUSIC),
        checkBucket(s3, process.env.B2_BUCKET_COVERS)
      ]);

      report.backblaze.musicBucket = bucketResults[0];
      report.backblaze.coversBucket = bucketResults[1];

      report.backblaze.connection =
        bucketResults.every(item => item.status === 'PASS')
          ? 'PASS'
          : 'PARTIAL / FAILED';

      s3.destroy();

    } catch (error) {
      report.backblaze.connection = 'FAILED';
      report.backblaze.error = safeError(error);
    }
  } else {
    report.backblaze.connection = 'MISSING CONFIGURATION';
  }

  const tablePass = Object.values(
    report.supabase.tables
  ).filter(item => item.status === 'PASS').length;

  const tableTotal = Object.keys(
    report.supabase.tables
  ).length;

  report.summary = {
    supabaseConnection: report.supabase.connection,
    databaseTablesPassing: `${tablePass}/${tableTotal}`,
    backblazeConnection: report.backblaze.connection,
    creatorAuthentication: report.creatorAuthentication
  };

  report.success =
    report.supabase.connection === 'PASS' &&
    tablePass === tableTotal &&
    report.backblaze.connection === 'PASS';

  return res.status(200).json(report);
};
