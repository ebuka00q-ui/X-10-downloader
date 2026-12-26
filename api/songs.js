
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

const SONG_FIELDS = [
  'title',
  'artist',
  'cover_url',
  'audio_url',
  'genre',
  'mood',
  'lyrics',
  'release_date',
  'is_premium',
  'release_id',
  'track_number',
  'disc_number',
  'audio_storage_key',
  'cover_storage_key',
  'audio_mime_type',
  'audio_file_size_bytes',
  'duration_seconds',
  'synced_lyrics',
  'lyrics_format',
  'isrc',
  'is_explicit',
  'status'
];

const PUBLIC_FIELDS = `
  id,
  title,
  artist,
  cover_url,
  genre,
  mood,
  lyrics,
  release_date,
  is_premium,
  release_id,
  track_number,
  disc_number,
  duration_seconds,
  synced_lyrics,
  lyrics_format,
  isrc,
  is_explicit,
  status,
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

function validUUID(value) {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

function validDateOnly(value) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function validateSong(data, creating = false) {
  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data)
  ) {
    return 'Song data must be an object.';
  }

  const fields = Object.keys(data);

  if (fields.length === 0) {
    return 'No song information was provided.';
  }

  for (const field of fields) {
    if (!SONG_FIELDS.includes(field)) {
      return `The field "${field}" cannot be changed.`;
    }
  }

  if (
    creating &&
    (
      typeof data.title !== 'string' ||
      !data.title.trim()
    )
  ) {
    return 'A song title is required.';
  }

  if (
    data.status !== undefined &&
    !['draft', 'published', 'archived'].includes(data.status)
  ) {
    return 'Invalid song status.';
  }

  if (
    data.lyrics_format !== undefined &&
    data.lyrics_format !== null &&
    !['plain_text', 'lrc', 'json'].includes(data.lyrics_format)
  ) {
    return 'Lyrics format must be plain_text, lrc or json.';
  }

  const textLimits = {
    title: 200,
    artist: 200,
    cover_url: 2000,
    audio_url: 2000,
    genre: 100,
    mood: 100,
    lyrics: 50000,
    audio_storage_key: 500,
    cover_storage_key: 500,
    audio_mime_type: 150,
    isrc: 20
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

  if (typeof data.title === 'string' && !data.title.trim()) {
    return 'Song title cannot be empty.';
  }

  for (const field of [
    'track_number',
    'disc_number',
    'duration_seconds',
    'audio_file_size_bytes'
  ]) {
    if (data[field] === undefined || data[field] === null) {
      continue;
    }

    if (
      !Number.isSafeInteger(data[field]) ||
      data[field] < (
        field === 'duration_seconds' ||
        field === 'audio_file_size_bytes' ? 0 : 1
      )
    ) {
      return `${field} has an invalid number.`;
    }
  }

  for (const field of ['is_premium', 'is_explicit']) {
    if (
      data[field] !== undefined &&
      data[field] !== null &&
      typeof data[field] !== 'boolean'
    ) {
      return `${field} must be true or false.`;
    }
  }

  if (
    data.release_id !== undefined &&
    data.release_id !== null &&
    !validUUID(data.release_id)
  ) {
    return 'Invalid release ID.';
  }

  if (
    data.release_date !== undefined &&
    data.release_date !== null &&
    !validDateOnly(data.release_date)
  ) {
    return 'Release date must be a real date in YYYY-MM-DD format.';
  }

  if (
    data.synced_lyrics !== undefined &&
    data.synced_lyrics !== null
  ) {
    if (
      typeof data.synced_lyrics !== 'object' ||
      JSON.stringify(data.synced_lyrics).length > 100000
    ) {
      return 'Synced lyrics must be a valid JSON object or array under 100 KB.';
    }
  }

  return null;
}

async function getReleaseStatus(releaseId) {
  if (!releaseId) {
    return { exists: true, published: true };
  }

  const { data, error } = await supabase
    .from('releases')
    .select('id, status')
    .eq('id', releaseId)
    .maybeSingle();

  if (error || !data) {
    return { exists: false, published: false };
  }

  return {
    exists: true,
    published: data.status === 'published'
  };
}

function hidePrivateStorageFields(song) {
  const {
    audio_url,
    audio_storage_key,
    cover_storage_key,
    ...publicSong
  } = song;

  return publicSong;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (
    !process.env.SUPABASE_URL ||
    !process.env.SUPABASE_SERVICE_ROLE_KEY
  ) {
    return res.status(500).json({
      error: 'The song service is not configured.'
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
    // GET: Retrieve songs.

    if (req.method === 'GET') {
      const songId = req.query?.id;
      const releaseId = req.query?.release_id;

      if (releaseId && !validUUID(releaseId)) {
        return res.status(400).json({
          error: 'Invalid release ID.'
        });
      }

      let query = supabase
        .from('songs')
        .select(isCreator ? '*' : PUBLIC_FIELDS)
        .order('created_at', { ascending: false });

      if (!isCreator) {
        query = query.eq('status', 'published');
      }

      if (releaseId) {
        query = query.eq('release_id', releaseId);
      }

      // Individual song lookup.

      if (songId !== undefined) {
        const numericId = Number(songId);

        if (
          !Number.isSafeInteger(numericId) ||
          numericId <= 0
        ) {
          return res.status(400).json({
            error: 'Invalid song ID.'
          });
        }

        query = query.eq('id', numericId);

        const { data, error } = await query.maybeSingle();

        if (error) {
          console.error('Song lookup failed:', error.message);

          return res.status(500).json({
            error: 'Unable to retrieve this song.'
          });
        }

        if (!data) {
          return res.status(404).json({
            error: 'Song not found.'
          });
        }

        // IMPORTANT:
        // A Listener must not retrieve a published song
        // belonging to an unpublished release.

        if (!isCreator && data.release_id) {
          const release = await getReleaseStatus(data.release_id);

          if (!release.exists || !release.published) {
            return res.status(404).json({
              error: 'Song not found.'
            });
          }
        }

        return res.status(200).json({
          song: isCreator
            ? data
            : hidePrivateStorageFields(data)
        });
      }

      // Song collection lookup.

      const { data, error } = await query.limit(300);

      if (error) {
        console.error('Song listing failed:', error.message);

        return res.status(500).json({
          error: 'Unable to retrieve songs.'
        });
      }

      let result = data || [];

      if (!isCreator) {
        const linkedReleaseIds = [
          ...new Set(
            result
              .map(song => song.release_id)
              .filter(Boolean)
          )
        ];

        if (linkedReleaseIds.length > 0) {
          const { data: publishedReleases, error: releaseError } =
            await supabase
              .from('releases')
              .select('id')
              .in('id', linkedReleaseIds)
              .eq('status', 'published');

          if (releaseError) {
            console.error(
              'Published release check failed:',
              releaseError.message
            );

            return res.status(500).json({
              error: 'Unable to verify song availability.'
            });
          }

          const allowedReleaseIds = new Set(
            (publishedReleases || []).map(release => release.id)
          );

          result = result.filter(song =>
            song.release_id === null ||
            allowedReleaseIds.has(song.release_id)
          );
        }

        result = result.map(hidePrivateStorageFields);
      }

      return res.status(200).json({
        songs: result
      });
    }

    // POST: Create a new song.

    if (req.method === 'POST') {
      const song = req.body?.song;

      const validationError = validateSong(song, true);

      if (validationError) {
        return res.status(400).json({
          error: validationError
        });
      }

      const newSong = {
        ...song,
        status: song.status || 'draft'
      };

      // Confirm that a linked release actually exists.

      if (newSong.release_id) {
        const release = await getReleaseStatus(newSong.release_id);

        if (!release.exists) {
          return res.status(400).json({
            error: 'The selected release does not exist.'
          });
        }

        if (
          newSong.status === 'published' &&
          !release.published
        ) {
          return res.status(400).json({
            error: 'The linked release must be published before this song can be published.'
          });
        }
      }

      // Do not supply an ID.
      // Supabase generates songs.id automatically.

      const { data, error } = await supabase
        .from('songs')
        .insert(newSong)
        .select('*')
        .single();

      if (error) {
        console.error('Song creation failed:', error.message);

        return res.status(500).json({
          error: 'Unable to create this song.'
        });
      }

      return res.status(201).json({
        success: true,
        message: 'Song created successfully.',
        song: data
      });
    }

    // PATCH: Update an existing song.

    if (req.method === 'PATCH') {
      const songId = Number(req.body?.id);
      const updates = req.body?.updates;

      if (
        !Number.isSafeInteger(songId) ||
        songId <= 0
      ) {
        return res.status(400).json({
          error: 'A valid song ID is required.'
        });
      }

      const validationError = validateSong(updates);

      if (validationError) {
        return res.status(400).json({
          error: validationError
        });
      }

      const { data: existing, error: lookupError } = await supabase
        .from('songs')
        .select('id, status, release_id')
        .eq('id', songId)
        .maybeSingle();

      if (lookupError || !existing) {
        return res.status(404).json({
          error: 'Song not found.'
        });
      }

      const nextStatus = updates.status || existing.status;

      const nextReleaseId =
        updates.release_id !== undefined
          ? updates.release_id
          : existing.release_id;

      // Validate the selected release, including when
      // changing a song's release while it is still a draft.

      if (nextReleaseId) {
        const release = await getReleaseStatus(nextReleaseId);

        if (!release.exists) {
          return res.status(400).json({
            error: 'The selected release does not exist.'
          });
        }

        if (
          nextStatus === 'published' &&
          !release.published
        ) {
          return res.status(400).json({
            error: 'The linked release must be published before this song can be published.'
          });
        }
      }

      const finalUpdates = {
        ...updates,
        updated_at: new Date().toISOString()
      };

      const { data, error } = await supabase
        .from('songs')
        .update(finalUpdates)
        .eq('id', songId)
        .select('*')
        .single();

      if (error) {
        console.error('Song update failed:', error.message);

        return res.status(500).json({
          error: 'Unable to update this song.'
        });
      }

      return res.status(200).json({
        success: true,
        message: 'Song updated successfully.',
        song: data
      });
    }

  } catch (error) {
    console.error('Song backend error:', error.message);

    return res.status(500).json({
      error: 'The song service encountered an error.'
    });
  }
};
