// Creator email confirmation, password verification, and read-only dashboard.
const { S3Client, HeadBucketCommand, ListObjectsV2Command } = require('@aws-sdk/client-s3');
const { getAdminClient, sendError, readJsonBody, issueSession, checkApprovedAccount, requireCreator, requireCreatorPassword, logSecurityEvent } = require('../lib/creator-security');
const ENV = { endpoint: process.env.IDRIVE_E2_ENDPOINT, region: process.env.IDRIVE_E2_REGION, accessKeyId: process.env.IDRIVE_E2_ACCESS_KEY_ID, secretAccessKey: process.env.IDRIVE_E2_SECRET_ACCESS_KEY, bucketMusic: process.env.IDRIVE_E2_BUCKET_MUSIC, bucketCovers: process.env.IDRIVE_E2_BUCKET_COVERS };
const MUSIC = 'vic-sound-music', COVERS = 'vic-sound-covers', TABLES = ['releases', 'songs', 'vic_test_songs'];
const s3 = ENV.endpoint && ENV.accessKeyId && ENV.secretAccessKey ? new S3Client({ endpoint: ENV.endpoint, region: ENV.region || 'us-east-1', credentials: { accessKeyId: ENV.accessKeyId, secretAccessKey: ENV.secretAccessKey }, forcePathStyle: true }) : null;
async function bucketCheck(name) { if (!s3 || !name) return { ok: false, error: 'Not configured' }; try { await s3.send(new HeadBucketCommand({ Bucket: name })); return { ok: true }; } catch (e) { return { ok: false, error: e.name || 'Bucket check failed' }; } }
async function bucketStats(name) { let count = 0, bytes = 0, token; try { do { const r = await s3.send(new ListObjectsV2Command({ Bucket: name, ContinuationToken: token, MaxKeys: 1000 })); for (const x of (r.Contents || [])) { count++; bytes += Number(x.Size || 0); } token = r.IsTruncated ? r.NextContinuationToken : undefined; if (r.IsTruncated && !token) throw new Error('Pagination incomplete'); } while (token); return { ok: true, count, bytes }; } catch (e) { return { ok: false, error: e.name || 'List failed' }; } }
async function tableCount(table) { const { count, error } = await getAdminClient().from(table).select('id', { count: 'exact', head: true }); return error ? { ok: false, error: error.message } : { ok: true, count: count || 0 }; }
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return sendError(res, 405, 'METHOD', 'Method not allowed.'); }
  const body = readJsonBody(req);
  try {
    if (body.action === 'email-check') {
      if (typeof body.email !== 'string' || body.email.trim().toLowerCase() !== 'ebuka00q@gmail.com') { await logSecurityEvent(null, 'email_check', 'failure', { reason: 'not approved address' }); return sendError(res, 404, 'NOT_FOUND', 'Creator configuration could not be confirmed.'); }
      const user = await checkApprovedAccount();
      if (!user) return sendError(res, 404, 'NOT_FOUND', 'Creator configuration could not be confirmed.');
      await logSecurityEvent(user.id, 'email_check', 'success', {});
      return res.status(200).json({ success: true, message: 'Configuration confirmed.', token: issueSession('email') });
    }
    if (body.action === 'password-verify') {
      const authHeader = req.headers.authorization;
      if (!authHeader) return sendError(res, 401, 'AUTH', 'Confirm the approved email first.');
      const { requireEmailSession } = require('../lib/creator-security');
      const pre = await requireEmailSession(req);
      if (!pre.ok) return sendError(res, pre.status, pre.code, pre.message);
      if (body.purpose !== undefined && body.purpose !== 'test_reset') return sendError(res, 400, 'VALIDATION', 'Invalid password verification purpose.');
      const pw = requireCreatorPassword(req, body);
      const detail = body.purpose === 'test_reset' ? { purpose: 'test_reset' } : {};
      if (!pw.ok) { await logSecurityEvent(pre.user.id, 'password_verify', 'failure', detail); return sendError(res, pw.status, pw.code, pw.message); }
      await logSecurityEvent(pre.user.id, 'password_verify', 'success', detail);
      return res.status(200).json({ success: true, token: issueSession('verified') });
    }
    const auth = await requireCreator(req);
    if (!auth.ok) return sendError(res, auth.status, auth.code, auth.message);
    const userId = auth.user.id;
    if (!s3) return sendError(res, 500, 'CONFIG', 'IDrive E2 is not configured on the server.');
    if (ENV.bucketMusic !== MUSIC || ENV.bucketCovers !== COVERS) return sendError(res, 500, 'CONFIG', 'Configured bucket names do not match the approved buckets.');
    if (body.action === 'status') {
      const [music, covers] = await Promise.all([bucketCheck(MUSIC), bucketCheck(COVERS)]);
      const { error } = await getAdminClient().from('creator_access').select('user_id').eq('user_id', userId).single();
      await logSecurityEvent(userId, 'dashboard_status', 'success', { music: music.ok, covers: covers.ok, supabase: !error });
      return res.status(200).json({ success: true, supabase: { ok: !error }, idrive: { music: { ok: music.ok }, covers: { ok: covers.ok } } });
    }
    if (body.action === 'stats' || body.action === 'reset-preview') {
      const [music, covers] = await Promise.all([bucketStats(MUSIC), bucketStats(COVERS)]);
      const db = {}; for (const t of TABLES) db[t] = await tableCount(t);
      if (!music.ok || !covers.ok || TABLES.some(t => !db[t].ok)) return sendError(res, 500, 'READ', 'Could not read every approved storage bucket and catalogue table. No deletion was started.');
      if (body.action === 'stats') return res.status(200).json({ success: true, musicBucket: { objectCount: music.count, totalBytes: music.bytes }, coversBucket: { objectCount: covers.count, totalBytes: covers.bytes }, database: { releases: db.releases, songs: db.songs, vic_test_songs: db.vic_test_songs }, quota: { available: false, reason: 'Supabase quota figures are not exposed to this function.' } });
      return res.status(200).json({ success: true, action: 'reset-preview', deletionStarted: false, scope: { idriveBuckets: [{ name: MUSIC, objectCount: music.count }, { name: COVERS, objectCount: covers.count }], supabaseTables: TABLES.map(t => ({ name: t, rowCount: db[t].count, ok: true })) }, excluded: ['Supabase Storage', 'Backblaze', 'Cloudflare', 'all other IDrive buckets', 'all other database tables', 'Creator access and security records'] });
    }
    return sendError(res, 400, 'VALIDATION', 'Unknown action.');
  } catch (e) { console.error('creator-security:', e.name || 'Error'); return sendError(res, 500, 'SERVER', 'Unexpected server error.'); }
};
