
const { createClient } = require('@supabase/supabase-js');

const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand
} = require('@aws-sdk/client-s3');

const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const crypto = require('crypto');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  }
);

const s3 = new S3Client({
  endpoint: process.env.B2_S3_ENDPOINT,
  region: process.env.B2_REGION,
  credentials: {
    accessKeyId: process.env.B2_KEY_ID,
    secretAccessKey: process.env.B2_APPLICATION_KEY
  },
  forcePathStyle: true
});

const MUSIC_BUCKET = process.env.B2_BUCKET_MUSIC;
const COVERS_BUCKET = process.env.B2_BUCKET_COVERS;

const UPLOAD_EXPIRY = 300;
const DOWNLOAD_EXPIRY = 900;

const FILE_TYPES = {
  music: {
    'audio/mpeg': 'mp3',
    'audio/mp4': 'm4a',
    'audio/aac': 'aac',
    'audio/wav': 'wav',
    'audio/x-wav': 'wav',
    'audio/flac': 'flac',
    'audio/ogg': 'ogg',
    'audio/webm': 'webm'
  },

  cover: {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp'
  }
};

const MAX_FILE_SIZES = {
  music: 100 * 1024 * 1024,
  cover: 10 * 1024 * 1024
};

function creatorAuthorized(req) {
  const expected = process.env.CREATOR_ACCESS_PASSWORD;
  const supplied = req.headers['x-creator-password'];

  if (
    typeof expected !== 'string' ||
    expected.length < 12 ||
    typeof supplied !== 'string'
  ) {
    return false;
  }

  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);

  if (a.length !== b.length) return false;

  return crypto.timingSafeEqual(a, b);
}

function validUUID(value) {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

function getBucket(type) {
  return type === 'music' ? MUSIC_BUCKET : COVERS_BUCKET;
}

function configurationIsValid() {
  return Boolean(
    process.env.SUPABASE_URL &&
    process.env.SUPABASE_SERVICE_ROLE_KEY &&
    process.env.B2_S3_ENDPOINT &&
    process.env.B2_REGION &&
    MUSIC_BUCKET &&
    COVERS_BUCKET &&
    process.env.B2_KEY_ID &&
    process.env.B2_APPLICATION_KEY
  );
}

function validStorageKey(asset, key, contentType) {
  if (
    typeof key !== 'string' ||
    typeof contentType !== 'string'
  ) {
    return false;
  }

  const extension = FILE_TYPES[asset]?.[contentType];

  if (!extension) return false;

  const folder = asset === 'music' ? 'audio' : 'artwork';

  const escapedExtension = extension.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const pattern = new RegExp(
    `^${folder}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.${escapedExtension}$`,
    'i'
  );

  return pattern.test(key);
}

async function getSongObject(songId, asset) {
  const { data: song, error } = await supabase
    .from('songs')
    .select('id, status, release_id, audio_storage_key, cover_storage_key')
    .eq('id', songId)
    .maybeSingle();

  if (error || !song) return null;

  if (asset === 'audio' || asset === 'cover') {
    const key = asset === 'audio'
      ? song.audio_storage_key
      : song.cover_storage_key;

    if (!key || song.status !== 'published') return null;

    if (song.release_id) {
      const { data: release, error: releaseError } = await supabase
        .from('releases')
        .select('id, status')
        .eq('id', song.release_id)
        .maybeSingle();

      if (
        releaseError ||
        !release ||
        release.status !== 'published'
      ) {
        return null;
      }
    }

    return {
      bucket: asset === 'audio' ? MUSIC_BUCKET : COVERS_BUCKET,
      key
    };
  }

  return null;
}

async function getReleaseCover(releaseId) {
  const { data: release, error } = await supabase
    .from('releases')
    .select('id, status, cover_storage_key')
    .eq('id', releaseId)
    .maybeSingle();

  if (
    error ||
    !release ||
    release.status !== 'published' ||
    !release.cover_storage_key
  ) {
    return null;
  }

  return {
    bucket: COVERS_BUCKET,
    key: release.cover_storage_key
  };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (!configurationIsValid()) {
    return res.status(500).json({
      error: 'The storage service is not properly configured.'
    });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');

    return res.status(405).json({
      error: 'Method not allowed.'
    });
  }

  try {
    const body = req.body || {};
    const action = body.action;
    const isCreator = creatorAuthorized(req);

    // ACTION 1: Create a private upload URL.

    if (action === 'create-upload-url') {
      if (!isCreator) {
        return res.status(401).json({
          error: 'Creator authorization required.'
        });
      }

      const { asset, contentType } = body;

      if (!['music', 'cover'].includes(asset)) {
        return res.status(400).json({
          error: 'Asset must be music or cover.'
        });
      }

      const extension = FILE_TYPES[asset][contentType];

      if (!extension) {
        return res.status(400).json({
          error: 'This file type is not supported.'
        });
      }

      const bucket = getBucket(asset);
      const folder = asset === 'music' ? 'audio' : 'artwork';

      const key = `${folder}/${crypto.randomUUID()}.${extension}`;

      const command = new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        ContentType: contentType,
        CacheControl: 'private, no-store'
      });

      const uploadUrl = await getSignedUrl(
        s3,
        command,
        { expiresIn: UPLOAD_EXPIRY }
      );

      return res.status(200).json({
        success: true,
        uploadUrl,
        storageKey: key,
        asset,
        contentType,
        expiresIn: UPLOAD_EXPIRY,
        maxFileSizeBytes: MAX_FILE_SIZES[asset],
        message: 'Upload URL created. Upload the file directly to Backblaze B2.'
      });
    }

    // ACTION 2: Verify an uploaded file.
    // Creator authorization is required.
    // Files exceeding the limit or with the wrong type are deleted.

    if (action === 'verify-upload') {
      if (!isCreator) {
        return res.status(401).json({
          error: 'Creator authorization required.'
        });
      }

      const { asset, storageKey, contentType } = body;

      if (!['music', 'cover'].includes(asset)) {
        return res.status(400).json({
          error: 'Asset must be music or cover.'
        });
      }

      if (!validStorageKey(asset, storageKey, contentType)) {
        return res.status(400).json({
          error: 'Invalid upload details.'
        });
      }

      const bucket = getBucket(asset);

      let uploaded;

      try {
        uploaded = await s3.send(
          new HeadObjectCommand({
            Bucket: bucket,
            Key: storageKey
          })
        );
      } catch (error) {
        if (
          error.name === 'NotFound' ||
          error.name === 'NoSuchKey' ||
          error.$metadata?.httpStatusCode === 404
        ) {
          return res.status(404).json({
            error: 'Uploaded file was not found.'
          });
        }

        throw error;
      }

      const actualSize = Number(uploaded.ContentLength);
      const actualType = uploaded.ContentType;

      const sizeIsValid =
        Number.isSafeInteger(actualSize) &&
        actualSize > 0 &&
        actualSize <= MAX_FILE_SIZES[asset];

      const typeIsValid = actualType === contentType;

      if (!sizeIsValid || !typeIsValid) {
        await s3.send(
          new DeleteObjectCommand({
            Bucket: bucket,
            Key: storageKey
          })
        );

        return res.status(400).json({
          error: !sizeIsValid
            ? 'File exceeds the allowed size or is empty. The uploaded file was deleted.'
            : 'Uploaded file type does not match. The uploaded file was deleted.'
        });
      }

      return res.status(200).json({
        success: true,
        verified: true,
        asset,
        storageKey,
        contentType: actualType,
        fileSizeBytes: actualSize,
        maxFileSizeBytes: MAX_FILE_SIZES[asset],
        message: 'Upload verified successfully.'
      });
    }

    // ACTION 3: Create a temporary download URL.
    // Listener can access published assets only.
    // Creator can access existing assets too.

    if (action === 'get-download-url') {
      const { asset, songId, releaseId } = body;

      let object;

      if (asset === 'audio' || asset === 'song-cover') {
        if (
          !Number.isSafeInteger(Number(songId)) ||
          Number(songId) <= 0
        ) {
          return res.status(400).json({
            error: 'A valid song ID is required.'
          });
        }

        const numericSongId = Number(songId);

        if (isCreator) {
          const { data: song, error } = await supabase
            .from('songs')
            .select('id, audio_storage_key, cover_storage_key')
            .eq('id', numericSongId)
            .maybeSingle();

          if (error || !song) {
            return res.status(404).json({
              error: 'Song not found.'
            });
          }

          const key = asset === 'audio'
            ? song.audio_storage_key
            : song.cover_storage_key;

          object = key
            ? {
                bucket: asset === 'audio'
                  ? MUSIC_BUCKET
                  : COVERS_BUCKET,
                key
              }
            : null;
        } else {
          object = await getSongObject(
            numericSongId,
            asset === 'audio' ? 'audio' : 'cover'
          );
        }
      } else if (asset === 'release-cover') {
        if (!validUUID(releaseId)) {
          return res.status(400).json({
            error: 'A valid release ID is required.'
          });
        }

        if (isCreator) {
          const { data: release, error } = await supabase
            .from('releases')
            .select('id, cover_storage_key')
            .eq('id', releaseId)
            .maybeSingle();

          if (error || !release) {
            return res.status(404).json({
              error: 'Release not found.'
            });
          }

          object = release.cover_storage_key
            ? {
                bucket: COVERS_BUCKET,
                key: release.cover_storage_key
              }
            : null;
        } else {
          object = await getReleaseCover(releaseId);
        }
      } else {
        return res.status(400).json({
          error: 'Invalid asset type.'
        });
      }

      if (!object) {
        return res.status(404).json({
          error: 'This file is unavailable.'
        });
      }

      const downloadUrl = await getSignedUrl(
        s3,
        new GetObjectCommand({
          Bucket: object.bucket,
          Key: object.key,
          ResponseCacheControl: 'private, no-store'
        }),
        { expiresIn: DOWNLOAD_EXPIRY }
      );

      return res.status(200).json({
        success: true,
        downloadUrl,
        expiresIn: DOWNLOAD_EXPIRY
      });
    }

    return res.status(400).json({
      error: 'Unknown storage action.'
    });

  } catch (error) {
    console.error('Storage backend error:', error.message);

    return res.status(500).json({
      error: 'The storage service encountered an error.'
    });
  }
};
