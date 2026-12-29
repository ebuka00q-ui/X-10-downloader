
const { createClient } = require('@supabase/supabase-js');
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

const RELEASE_TYPES = [
  'single',
  'ep',
  'album',
  'remix',
  'compilation',
  'mixtape',
  'soundtrack',
  'live',
  'other'
];

const RELEASE_STATUSES = [
  'draft',
  'processing',
  'scheduled',
  'published',
  'archived'
];

const FINGERPRINT_STATUSES = [
  'pending',
  'processing',
  'verified',
  'failed',
  'not_required'
];

const RELEASE_FIELDS = [
  'title',
  'artist',
  'release_type',
  'release_variant',
  'cover_url',
  'cover_storage_key',
  'release_date',
  'genre',
  'mood',
  'description',
  'record_label',
  'upc',
  'catalogue_number',
  'language',
  'copyright_info',
  'publish_destination',
  'status',
  'fingerprint_status',
  'fingerprint_provider',
  'fingerprint_reference',
  'fingerprint_checked_at',
  'fingerprint_notes',
  'scheduled_at'
];

const PUBLIC_FIELDS = `
  id,
  title,
  artist,
  release_type,
  release_variant,
  cover_url,
  release_date,
  genre,
  mood,
  description,
  record_label,
  language,
  publish_destination,
  status,
  published_at,
  created_at,
  updated_at
`;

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

function validateRelease(data, creating = false) {
  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data)
  ) {
    return 'Release data must be an object.';
  }

  const fields = Object.keys(data);

  if (fields.length === 0) {
    return 'No release information was provided.';
  }

  for (const field of fields) {
    if (!RELEASE_FIELDS.includes(field)) {
      return `The field "${field}" cannot be changed.`;
    }
  }

  if (creating && (!data.title || !data.artist)) {
    return 'Release title and artist are required.';
  }

  if (
    data.release_type !== undefined &&
    !RELEASE_TYPES.includes(data.release_type)
  ) {
    return 'Invalid release type.';
  }

  if (
    data.status !== undefined &&
    !RELEASE_STATUSES.includes(data.status)
  ) {
    return 'Invalid release status.';
  }

  if (
    data.fingerprint_status !== undefined &&
    !FINGERPRINT_STATUSES.includes(data.fingerprint_status)
  ) {
    return 'Invalid fingerprint status.';
  }

  if (
    data.publish_destination !== undefined &&
    data.publish_destination !== null &&
    !['home', 'latest'].includes(data.publish_destination)
  ) {
    return 'Publish destination must be home or latest.';
  }

  const textLimits = {
    title: 200,
    artist: 200,
    release_variant: 100,
    cover_url: 2000,
    cover_storage_key: 500,
    genre: 100,
    mood: 100,
    description: 5000,
    record_label: 200,
    upc: 100,
    catalogue_number: 100,
    language: 100,
    copyright_info: 500,
    fingerprint_provider: 100,
    fingerprint_reference: 500,
    fingerprint_notes: 2000
  };

  for (const [field, maxLength] of Object.entries(textLimits)) {
    if (data[field] === undefined || data[field] === null) {
      continue;
    }

    if (
      typeof data[field] !== 'string' ||
      data[field].length > maxLength
    ) {
      return `${field} must be text under ${maxLength} characters.`;
    }
  }

  if (data.upc !== undefined && data.upc !== null) {
    if (!data.upc.trim()) {
      return 'UPC cannot be an empty string.';
    }
  }

  for (const field of [
    'release_date',
    'scheduled_at',
    'fingerprint_checked_at'
  ]) {
    if (data[field] !== undefined && data[field] !== null) {
      if (
        typeof data[field] !== 'string' ||
        Number.isNaN(Date.parse(data[field]))
      ) {
        return `${field} must be a valid date or timestamp.`;
      }
    }
  }

  if (
    data.status === 'published' &&
    data.fingerprint_status !== undefined &&
    !['verified', 'not_required'].includes(data.fingerprint_status)
  ) {
    return 'A release must have a verified or not_required fingerprint status before publishing.';
  }

  return null;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (
    !process.env.SUPABASE_URL ||
    !process.env.SUPABASE_SERVICE_ROLE_KEY
  ) {
    return res.status(500).json({
      error: 'The release service is not configured.'
    });
  }

  if (!['GET', 'POST', 'PATCH'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST, PATCH');

    return res.status(405).json({
      error: 'Method not allowed.'
    });
  }

  const isCreator = creatorAuthorized(req);

  if (
    ['POST', 'PATCH'].includes(req.method) &&
    !isCreator
  ) {
    return res.status(401).json({
      error: 'Creator authorization required.'
    });
  }

  try {
    // GET: Listener sees published releases only.
    // Authorized Creator can see all releases.

    if (req.method === 'GET') {
      const releaseId = req.query?.id;

      let query = supabase
        .from('releases')
        .select(isCreator ? '*' : PUBLIC_FIELDS)
        .order('created_at', { ascending: false });

      if (!isCreator) {
        query = query.eq('status', 'published');
      }

      if (releaseId) {
        query = query.eq('id', releaseId);

        const { data, error } = await query.maybeSingle();

        if (error) {
          console.error('Release lookup failed:', error.message);

          return res.status(500).json({
            error: 'Unable to retrieve this release.'
          });
        }

        if (!data) {
          return res.status(404).json({
            error: 'Release not found.'
          });
        }

        return res.status(200).json({
          release: data
        });
      }

      const { data, error } = await query.limit(200);

      if (error) {
        console.error('Release listing failed:', error.message);

        return res.status(500).json({
          error: 'Unable to retrieve releases.'
        });
      }

      return res.status(200).json({
        releases: data || []
      });
    }

    // POST: Create a new release.

    if (req.method === 'POST') {
      const release = req.body?.release;

      const validationError = validateRelease(release, true);

      if (validationError) {
        return res.status(400).json({
          error: validationError
        });
      }

      // New releases start as drafts unless explicitly
      // assigned another valid status.

      const newRelease = {
        ...release,
        status: release.status || 'draft'
      };

      if (newRelease.status === 'published') {
        if (
          !['verified', 'not_required'].includes(
            newRelease.fingerprint_status
          )
        ) {
          return res.status(400).json({
            error: 'Fingerprint verification is required before publishing.'
          });
        }

        newRelease.published_at = new Date().toISOString();
      }

      const { data, error } = await supabase
        .from('releases')
        .insert(newRelease)
        .select('*')
        .single();

      if (error) {
        console.error('Release creation failed:', error.message);

        return res.status(500).json({
          error: 'Unable to create this release.'
        });
      }

      return res.status(201).json({
        success: true,
        message: 'Release created successfully.',
        release: data
      });
    }

    // PATCH: Update an existing release.

    if (req.method === 'PATCH') {
      const releaseId = req.body?.id;
      const updates = req.body?.updates;

      if (
        typeof releaseId !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(releaseId)
      ) {
        return res.status(400).json({
          error: 'A valid release ID is required.'
        });
      }

      const validationError = validateRelease(updates);

      if (validationError) {
        return res.status(400).json({
          error: validationError
        });
      }

      // Load the existing release before applying changes.

      const { data: existing, error: lookupError } = await supabase
        .from('releases')
        .select('id, status, fingerprint_status')
        .eq('id', releaseId)
        .maybeSingle();

      if (lookupError || !existing) {
        return res.status(404).json({
          error: 'Release not found.'
        });
      }

      const nextStatus = updates.status || existing.status;
      const nextFingerprint =
        updates.fingerprint_status || existing.fingerprint_status;

      if (
        nextStatus === 'published' &&
        !['verified', 'not_required'].includes(nextFingerprint)
      ) {
        return res.status(400).json({
          error: 'Fingerprint verification is required before publishing.'
        });
      }

      const finalUpdates = {
        ...updates,
        updated_at: new Date().toISOString()
      };

      if (nextStatus === 'published' && existing.status !== 'published') {
        finalUpdates.published_at = new Date().toISOString();
      }

      if (nextStatus !== 'published') {
        finalUpdates.published_at = null;
      }

      const { data, error } = await supabase
        .from('releases')
        .update(finalUpdates)
        .eq('id', releaseId)
        .select('*')
        .single();

      if (error) {
        console.error('Release update failed:', error.message);

        return res.status(500).json({
          error: 'Unable to update this release.'
        });
      }

      return res.status(200).json({
        success: true,
        message: 'Release updated successfully.',
        release: data
      });
    }

  } catch (error) {
    console.error('Release backend error:', error.message);

    return res.status(500).json({
      error: 'The release service encountered an error.'
    });
  }
};
