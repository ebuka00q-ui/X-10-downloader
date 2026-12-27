// api/delete-song.js
const { createClient } = require('@supabase/supabase-js');
const { S3Client, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const crypto = require('crypto');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

const s3 = new S3Client({
  endpoint: process.env.B2_S3_ENDPOINT,
  region: process.env.B2_REGION,
  credentials: {
    accessKeyId: process.env.B2_KEY_ID,
    secretAccessKey: process.env.B2_APPLICATION_KEY,
  },
  forcePathStyle: true,
});

const MUSIC_BUCKET = process.env.B2_BUCKET_MUSIC;
const COVERS_BUCKET = process.env.B2_BUCKET_COVERS;

function creatorAuthorized(req) {
  const expected = process.env.CREATOR_ACCESS_PASSWORD;
  const supplied = req.headers['x-creator-password'];
  if (typeof expected !== 'string' || expected.length < 12 || typeof supplied !== 'string') return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  if (!creatorAuthorized(req)) {
    return res.status(401).json({ error: 'Creator authorization required.' });
  }
  const songId = Number(req.body?.songId);
  if (!Number.isSafeInteger(songId) || songId <= 0) {
    return res.status(400).json({ error: 'A valid song ID is required.' });
  }

  const { data: song, error: fetchError } = await supabase
    .from('songs')
    .select('id, audio_storage_key, cover_storage_key')
    .eq('id', songId)
    .maybeSingle();

  if (fetchError) return res.status(500).json({ error: 'Unable to look up the song.' });
  if (!song) return res.status(404).json({ error: 'Song not found.' });

  const deleted = { database: false, audio: false, cover: false };
  const storageErrors = [];

  if (song.audio_storage_key) {
    try {
      await s3.send(new DeleteObjectCommand({ Bucket: MUSIC_BUCKET, Key: song.audio_storage_key }));
      deleted.audio = true;
    } catch (e) {
      storageErrors.push(`Audio deletion failed: ${e.message}`);
    }
  } else deleted.audio = true;

  if (song.cover_storage_key) {
    try {
      await s3.send(new DeleteObjectCommand({ Bucket: COVERS_BUCKET, Key: song.cover_storage_key }));
      deleted.cover = true;
    } catch (e) {
      storageErrors.push(`Cover deletion failed: ${e.message}`);
    }
  } else deleted.cover = true;

  const { error: deleteError } = await supabase.from('songs').delete().eq('id', songId);
  if (deleteError) {
    return res.status(500).json({
      error: 'Database deletion failed.',
      deleted,
      storageErrors,
    });
  }
  deleted.database = true;

  return res.status(200).json({
    success: true,
    deleted,
    storageErrors,
    message: 'Test song deletion completed.',
  });
};
