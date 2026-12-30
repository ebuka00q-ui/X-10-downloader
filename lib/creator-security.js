// Shared server-only security helpers for VIC-SOUND Creator Security.
const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');

const APPROVED_CREATOR_UID = 'f05ebc04-793b-42fe-a07b-08568a9c2206';
const APPROVED_CREATOR_EMAIL = 'ebuka00q@gmail.com';
const SESSION_TTL_SECONDS = 15 * 60;
let adminClient;

function getAdminClient() {
  if (adminClient) return adminClient;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase server configuration missing');
  adminClient = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return adminClient;
}
function sendError(res, status, code, message) { return res.status(status).json({ success: false, code, error: message }); }
function readJsonBody(req) { let body = req.body; if (typeof body === 'string') { try { body = JSON.parse(body); } catch (_) { body = {}; } } return body && typeof body === 'object' ? body : {}; }
function bearer(req) { const h = req.headers && req.headers.authorization; const m = typeof h === 'string' && h.match(/^Bearer\s+(.+)$/i); return m ? m[1].trim() : null; }
function sessionSecret() { const s = process.env.CREATOR_SESSION_SECRET; if (typeof s !== 'string' || Buffer.byteLength(s) < 32) throw new Error('CREATOR_SESSION_SECRET must be at least 32 bytes'); return s; }
function issueSession(stage) { const now = Math.floor(Date.now() / 1000); const payload = Buffer.from(JSON.stringify({ sub: APPROVED_CREATOR_UID, email: APPROVED_CREATOR_EMAIL, stage, iat: now, exp: now + SESSION_TTL_SECONDS })).toString('base64url'); const sig = crypto.createHmac('sha256', sessionSecret()).update(payload).digest('base64url'); return payload + '.' + sig; }
function readSession(req) {
  const token = bearer(req); if (!token) return null; const parts = token.split('.'); if (parts.length !== 2) return null;
  try { const expected = crypto.createHmac('sha256', sessionSecret()).update(parts[0]).digest(); const actual = Buffer.from(parts[1], 'base64url'); if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null; const p = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')); if (p.sub !== APPROVED_CREATOR_UID || p.email !== APPROVED_CREATOR_EMAIL || !Number.isFinite(p.exp) || p.exp < Math.floor(Date.now() / 1000)) return null; return p; } catch (_) { return null; }
}
async function checkApprovedAccount() {
  const admin = getAdminClient(); const { data: result, error } = await admin.auth.admin.getUserById(APPROVED_CREATOR_UID); const user = result && result.user;
  if (error || !user || (user.email || '').toLowerCase() !== APPROVED_CREATOR_EMAIL || !(user.email_confirmed_at || user.confirmed_at)) return null;
  const { data: access, error: accessError } = await admin.from('creator_access').select('user_id,email,enabled').eq('user_id', APPROVED_CREATOR_UID).maybeSingle();
  if (accessError || !access || access.enabled !== true || (access.email || '').toLowerCase() !== APPROVED_CREATOR_EMAIL) return null;
  return user;
}
async function requireEmailSession(req) { const p = readSession(req); if (!p || (p.stage !== 'email' && p.stage !== 'verified')) return { ok: false, status: 401, code: 'AUTH', message: 'Confirm the approved Creator email first.' }; const user = await checkApprovedAccount(); if (!user) return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Creator configuration could not be confirmed.' }; return { ok: true, user, stage: p.stage }; }
async function requireCreator(req) { const auth = await requireEmailSession(req); if (!auth.ok) return auth; if (auth.stage !== 'verified') return { ok: false, status: 403, code: 'VERIFY', message: 'Complete device or Creator password verification first.' }; return auth; }
function creatorPasswordOk(value) { const expected = process.env.CREATOR_ACCESS_PASSWORD; if (typeof expected !== 'string' || expected.length < 12 || typeof value !== 'string') return false; const a = Buffer.from(expected); const b = Buffer.from(value); return a.length === b.length && crypto.timingSafeEqual(a, b); }
function requireCreatorPassword(req, body) { const supplied = (body && body.creatorPassword) || (req.headers && req.headers['x-creator-password']); return creatorPasswordOk(supplied) ? { ok: true } : { ok: false, status: 401, code: 'PASSWORD', message: 'Creator password is incorrect.' }; }
async function logSecurityEvent(userId, eventType, outcome, detail) { const allowed = ['started', 'success', 'failure', 'cancelled', 'info']; if (!allowed.includes(outcome)) outcome = 'failure'; const { error } = await getAdminClient().from('creator_security_events').insert({ user_id: userId || null, event_type: eventType, outcome, detail: detail || {}, created_at: new Date().toISOString() }); if (error) console.error('Security event could not be recorded:', error.code || 'DB_ERROR'); }
async function createChallenge(userId, purpose, challenge) { const value = challenge || crypto.randomBytes(32).toString('base64url'); const expiresAt = new Date(Date.now() + 300000).toISOString(); const { data, error } = await getAdminClient().from('creator_webauthn_challenges').insert({ user_id: userId, challenge: value, purpose, expires_at: expiresAt }).select('id,challenge,expires_at').single(); if (error || !data) throw new Error('Could not store WebAuthn challenge'); return data; }
async function consumeChallenge(userId, purpose, challenge) { const admin = getAdminClient(); const { data: row, error } = await admin.from('creator_webauthn_challenges').select('id,challenge,expires_at').eq('user_id', userId).eq('purpose', purpose).eq('challenge', challenge).is('consumed_at', null).gt('expires_at', new Date().toISOString()).maybeSingle(); if (error || !row) return null; const { data: used, error: updateError } = await admin.from('creator_webauthn_challenges').update({ consumed_at: new Date().toISOString() }).eq('id', row.id).is('consumed_at', null).select('id').maybeSingle(); return updateError || !used ? null : row; }
async function hasFreshPasskeyVerification(userId, purpose) { const since = new Date(Date.now() - 300000).toISOString(); const { data, error } = await getAdminClient().from('creator_security_events').select('id,detail').eq('user_id', userId).eq('event_type', 'passkey_authenticated').eq('outcome', 'success').gte('created_at', since).order('created_at', { ascending: false }).limit(10); return !error && Array.isArray(data) && data.some(row => row.detail && row.detail.purpose === purpose); }
async function hasFreshPasswordVerification(userId, purpose) { const since = new Date(Date.now() - 300000).toISOString(); const { data, error } = await getAdminClient().from('creator_security_events').select('id,detail').eq('user_id', userId).eq('event_type', 'password_verify').eq('outcome', 'success').gte('created_at', since).order('created_at', { ascending: false }).limit(10); return !error && Array.isArray(data) && data.some(row => row.detail && row.detail.purpose === purpose); }
module.exports = { APPROVED_CREATOR_UID, APPROVED_CREATOR_EMAIL, getAdminClient, sendError, readJsonBody, issueSession, checkApprovedAccount, requireEmailSession, requireCreator, creatorPasswordOk, requireCreatorPassword, logSecurityEvent, createChallenge, consumeChallenge, hasFreshPasskeyVerification, hasFreshPasswordVerification };
