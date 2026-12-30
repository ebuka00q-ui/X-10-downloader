// WebAuthn passkey registration and authentication.
const { generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse } = require('@simplewebauthn/server');
const { getAdminClient, sendError, readJsonBody, requireEmailSession, requireCreatorPassword, issueSession, createChallenge, consumeChallenge, logSecurityEvent } = require('../lib/creator-security');
const RP_ID = process.env.WEBAUTHN_RP_ID;
const RP_ORIGIN = process.env.WEBAUTHN_ORIGIN;
const PURPOSES = ['authenticate', 'publish', 'delete', 'restore', 'permanent_delete', 'test_reset'];
const b64bytes = s => new Uint8Array(Buffer.from(s, 'base64url'));
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return sendError(res, 405, 'METHOD', 'Method not allowed.'); }
  if (!RP_ID || !RP_ORIGIN) return sendError(res, 500, 'CONFIG', 'WebAuthn relying-party settings are missing.');
  const auth = await requireEmailSession(req); if (!auth.ok) return sendError(res, auth.status, auth.code, auth.message);
  const admin = getAdminClient(), userId = auth.user.id, body = readJsonBody(req);
  try {
    if (body.action === 'registration-options') {
      const pw = requireCreatorPassword(req, body); if (!pw.ok) return sendError(res, pw.status, pw.code, pw.message);
      const { data: old, error } = await admin.from('creator_passkeys').select('credential_id,transports').eq('user_id', userId);
      if (error) return sendError(res, 500, 'DB', 'Could not read existing passkeys.');
      const options = await generateRegistrationOptions({ rpName: 'VIC-SOUND', rpID: RP_ID, userID: Buffer.from(userId), userName: auth.user.email, userDisplayName: 'VIC-SOUND Creator', attestationType: 'none', excludeCredentials: (old || []).map(c => ({ id: c.credential_id, transports: Array.isArray(c.transports) ? c.transports : [] })), authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' } });
      await createChallenge(userId, 'register', options.challenge);
      return res.status(200).json({ success: true, options });
    }
    if (body.action === 'registration-verify') {
      const pw = requireCreatorPassword(req, body); if (!pw.ok) return sendError(res, pw.status, pw.code, pw.message);
      if (!body.response || !body.response.id) return sendError(res, 400, 'VALIDATION', 'WebAuthn response is missing.');
      const { data: challenge, error } = await admin.from('creator_webauthn_challenges').select('challenge').eq('user_id', userId).eq('purpose', 'register').is('consumed_at', null).gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (error || !challenge) return sendError(res, 400, 'CHALLENGE', 'Registration challenge expired or missing.');
      const v = await verifyRegistrationResponse({ response: body.response, expectedChallenge: challenge.challenge, expectedOrigin: RP_ORIGIN, expectedRPID: RP_ID, requireUserVerification: true });
      if (!v.verified || !v.registrationInfo) return sendError(res, 400, 'VERIFY', 'Passkey registration could not be verified.');
      const info = v.registrationInfo, credential = info.credential;
      const credentialId = credential ? credential.id : info.credentialID;
      const publicKey = credential ? credential.publicKey : info.credentialPublicKey;
      const counter = credential ? credential.counter : info.counter;
      const transports = (body.response.response && body.response.response.transports) || (credential && credential.transports) || [];
      const used = await consumeChallenge(userId, 'register', challenge.challenge); if (!used) return sendError(res, 409, 'CHALLENGE', 'Registration challenge has already been used.');
      const { error: insertError } = await admin.from('creator_passkeys').insert({ user_id: userId, credential_id: credentialId, public_key: Buffer.from(publicKey).toString('base64url'), sign_count: counter || 0, transports, device_type: info.credentialDeviceType || null, backed_up: !!info.credentialBackedUp, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
      if (insertError) return sendError(res, 409, 'DUPLICATE', 'Could not save this passkey; it may already be registered.');
      await logSecurityEvent(userId, 'passkey_registered', 'success', {});
      return res.status(200).json({ success: true, verified: true });
    }
    if (body.action === 'authentication-options') {
      const purpose = body.purpose; if (!PURPOSES.includes(purpose)) return sendError(res, 400, 'VALIDATION', 'Invalid verification purpose.');
      const { data: creds, error } = await admin.from('creator_passkeys').select('credential_id,transports').eq('user_id', userId);
      if (error || !creds || !creds.length) return sendError(res, 400, 'NO_PASSKEY', 'No passkey is registered. Register one or use Creator Access Password.');
      const options = await generateAuthenticationOptions({ rpID: RP_ID, allowCredentials: creds.map(c => ({ id: c.credential_id, transports: Array.isArray(c.transports) ? c.transports : [] })), userVerification: 'required' });
      await createChallenge(userId, purpose, options.challenge);
      return res.status(200).json({ success: true, purpose, options });
    }
    if (body.action === 'authentication-verify') {
      const purpose = body.purpose; if (!PURPOSES.includes(purpose) || !body.response || !body.response.id) return sendError(res, 400, 'VALIDATION', 'Invalid purpose or missing passkey response.');
      const { data: challenge, error } = await admin.from('creator_webauthn_challenges').select('challenge').eq('user_id', userId).eq('purpose', purpose).is('consumed_at', null).gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (error || !challenge) return sendError(res, 400, 'CHALLENGE', 'Authentication challenge expired or missing.');
      const { data: cred, error: credError } = await admin.from('creator_passkeys').select('id,credential_id,public_key,sign_count,transports').eq('user_id', userId).eq('credential_id', body.response.id).maybeSingle();
      if (credError || !cred) return sendError(res, 400, 'CREDENTIAL', 'This passkey is not registered.');
      const v = await verifyAuthenticationResponse({ response: body.response, expectedChallenge: challenge.challenge, expectedOrigin: RP_ORIGIN, expectedRPID: RP_ID, credential: { id: cred.credential_id, publicKey: b64bytes(cred.public_key), counter: Number(cred.sign_count) || 0, transports: Array.isArray(cred.transports) ? cred.transports : [] }, requireUserVerification: true });
      if (!v.verified) return sendError(res, 400, 'VERIFY', 'Device verification failed.');
      const used = await consumeChallenge(userId, purpose, challenge.challenge); if (!used) return sendError(res, 409, 'CHALLENGE', 'This verification challenge has already been used.');
      await admin.from('creator_passkeys').update({ sign_count: v.authenticationInfo.newCounter, last_used_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', cred.id);
      await logSecurityEvent(userId, 'passkey_authenticated', 'success', { purpose });
      return res.status(200).json({ success: true, verified: true, purpose, token: issueSession('verified') });
    }
    return sendError(res, 400, 'VALIDATION', 'Unknown passkey action.');
  } catch (e) { console.error('creator-passkey:', e.name || 'Error'); return sendError(res, 500, 'PASSKEY', 'Passkey operation failed. Check browser support and server configuration.'); }
};
