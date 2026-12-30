// Destructive test reset. Fixed allowlist only: two IDrive buckets and three catalogue tables.
const { S3Client, ListObjectsV2Command, DeleteObjectsCommand } = require('@aws-sdk/client-s3');
const { getAdminClient, sendError, requireCreator, requireCreatorPassword, hasFreshPasskeyVerification, logSecurityEvent, readJsonBody } = require('../lib/creator-security');
const E = { endpoint: process.env.IDRIVE_E2_ENDPOINT, region: process.env.IDRIVE_E2_REGION, accessKeyId: process.env.IDRIVE_E2_ACCESS_KEY_ID, secretAccessKey: process.env.IDRIVE_E2_SECRET_ACCESS_KEY, music: process.env.IDRIVE_E2_BUCKET_MUSIC, covers: process.env.IDRIVE_E2_BUCKET_COVERS };
const MUSIC = 'vic-sound-music', COVERS = 'vic-sound-covers', TABLES = ['releases', 'songs', 'vic_test_songs'];
const JOBS = 'creator_deletion_jobs', ITEMS = 'creator_deletion_items';
const s3 = E.endpoint && E.accessKeyId && E.secretAccessKey ? new S3Client({ endpoint: E.endpoint, region: E.region || 'us-east-1', credentials: { accessKeyId: E.accessKeyId, secretAccessKey: E.secretAccessKey }, forcePathStyle: true }) : null;
async function listKeys(bucket) { const keys = []; let token; try { do { const r = await s3.send(new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: token, MaxKeys: 1000 })); for (const x of r.Contents || []) if (x.Key) keys.push(x.Key); token = r.IsTruncated ? r.NextContinuationToken : undefined; if (r.IsTruncated && !token) throw new Error('Incomplete pagination'); } while (token); return { ok: true, keys }; } catch (e) { return { ok: false, error: e.name || 'List failed' }; } }
async function countRows(table) { const { count, error } = await getAdminClient().from(table).select('id', { count: 'exact', head: true }); return error ? { ok: false, error: error.message } : { ok: true, count: count || 0 }; }
async function updateJob(id, patch) { const { error } = await getAdminClient().from(JOBS).update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id); if (error) throw new Error('Deletion job audit update failed'); }
async function deleteObjects(bucket, keys) { for (let i = 0; i < keys.length; i += 1000) { const r = await s3.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: keys.slice(i, i + 1000).map(Key => ({ Key })), Quiet: false } })); if (r.Errors && r.Errors.length) throw new Error('Some storage objects could not be deleted'); } }
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return sendError(res, 405, 'METHOD', 'Method not allowed.'); }
  if (!s3 || E.music !== MUSIC || E.covers !== COVERS) return sendError(res, 500, 'CONFIG', 'Approved IDrive E2 configuration is missing or does not match.');
  const auth = await requireCreator(req); if (!auth.ok) return sendError(res, auth.status, auth.code, auth.message);
  const userId = auth.user.id, body = readJsonBody(req), admin = getAdminClient();
  try {
    if (body.action === 'preview') {
      const [music, covers] = await Promise.all([listKeys(MUSIC), listKeys(COVERS)]);
      if (!music.ok || !covers.ok) return sendError(res, 500, 'STORAGE', 'Could not completely list both approved buckets.');
      const counts = {}; for (const t of TABLES) counts[t] = await countRows(t);
      if (TABLES.some(t => !counts[t].ok)) return sendError(res, 500, 'DB', 'Could not count every catalogue table.');
      const now = new Date().toISOString();
      const { data: job, error } = await admin.from(JOBS).insert({ user_id: userId, operation: 'test_reset', status: 'previewed', previewed_at: now, created_at: now, updated_at: now }).select('id').single();
      if (error || !job) return sendError(res, 500, 'DB', 'Could not record reset preview.');
      await logSecurityEvent(userId, 'reset_previewed', 'success', { jobId: job.id });
      return res.status(200).json({ success: true, action: 'preview', jobId: job.id, deletionStarted: false, scope: { idriveBuckets: [{ name: MUSIC, objectCount: music.keys.length }, { name: COVERS, objectCount: covers.keys.length }], supabaseTables: TABLES.map(t => ({ name: t, rowCount: counts[t].count, ok: true })) } });
    }
    if (body.action !== 'execute') return sendError(res, 400, 'VALIDATION', 'Unknown action.');
    const pw = requireCreatorPassword(req, body); if (!pw.ok) return sendError(res, pw.status, pw.code, pw.message);
    if (body.confirmed !== true || !body.jobId) return sendError(res, 400, 'CONFIRMATION', 'A preview job and explicit confirmation are required.');
    const { data: job, error: jobError } = await admin.from(JOBS).select('id,user_id,operation,status,previewed_at').eq('id', body.jobId).maybeSingle();
    if (jobError || !job) return sendError(res, 404, 'JOB', 'Reset preview job not found.');
    if (job.user_id !== userId || job.operation !== 'test_reset') return sendError(res, 403, 'JOB', 'Reset job is not authorized.');
    if (job.status !== 'previewed' || !job.previewed_at) return sendError(res, 409, 'JOB', 'This preview is no longer executable. Create a new preview.');
    if (!(await hasFreshPasskeyVerification(userId, 'test_reset'))) return sendError(res, 403, 'PASSKEY', 'Fresh device passkey verification for test reset is required.');
    await updateJob(job.id, { status: 'executing', confirmed_at: new Date().toISOString(), password_verified_at: new Date().toISOString(), passkey_verified_at: new Date().toISOString() });
    await logSecurityEvent(userId, 'reset_execute_started', 'started', { jobId: job.id });
    const storage = {};
    for (const bucket of [MUSIC, COVERS]) {
      const listed = await listKeys(bucket); if (!listed.ok) throw new Error('Could not list ' + bucket);
      // Write audit records before deletion. Correct schema values are storage_object/idrive_e2.
      for (let i = 0; i < listed.keys.length; i += 500) {
        const rows = listed.keys.slice(i, i + 500).map(key => ({ job_id: job.id, resource_type: 'storage_object', resource_id: key, storage_provider: 'idrive_e2', storage_bucket: bucket, object_key: key, status: 'pending', created_at: new Date().toISOString(), updated_at: new Date().toISOString() }));
        if (rows.length) { const { error } = await admin.from(ITEMS).insert(rows); if (error) throw new Error('Could not record storage deletion audit.'); }
      }
      await deleteObjects(bucket, listed.keys);
      const verify = await listKeys(bucket); if (!verify.ok || verify.keys.length) throw new Error('Storage empty-check failed for ' + bucket);
      if (listed.keys.length) { const { error } = await admin.from(ITEMS).update({ status: 'deleted', updated_at: new Date().toISOString() }).eq('job_id', job.id).eq('storage_bucket', bucket); if (error) throw new Error('Could not update storage deletion audit.'); }
      storage[bucket] = { deleted: listed.keys.length, verifiedEmpty: true };
    }
    const database = {};
    for (const table of TABLES) {
      const before = await countRows(table); if (!before.ok) throw new Error('Could not count ' + table + ' before deletion');
      // Primary-key IDs are non-null. This works for UUID and bigint columns.
      const { error } = await admin.from(table).delete().not('id', 'is', null);
      if (error) throw new Error('Delete failed for ' + table);
      const after = await countRows(table); if (!after.ok || after.count !== 0) throw new Error('Could not verify ' + table + ' is empty');
      database[table] = { deleted: before.count, verifiedEmpty: true };
    }
    const finished = new Date().toISOString();
    await updateJob(job.id, { status: 'completed', deleted_at: finished });
    await logSecurityEvent(userId, 'reset_executed', 'success', { jobId: job.id, storage, database });
    return res.status(200).json({ success: true, action: 'execute', jobId: job.id, storage, database, completedAt: finished });
  } catch (e) {
    console.error('creator-reset:', e.name || 'Error');
    if (body.jobId) { try { await updateJob(body.jobId, { status: 'failed', error_detail: { message: 'Reset stopped. Check storage, database, and audit records before retrying.' } }); } catch (_) {} }
    await logSecurityEvent(userId, 'reset_execution_failed', 'failure', { jobId: body.jobId || null });
    return sendError(res, 500, 'RESET_STOPPED', 'Reset stopped. Some earlier storage operations may already have completed. Check the dashboard and audit records before retrying.');
  }
};
