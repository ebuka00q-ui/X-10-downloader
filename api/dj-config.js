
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

const EDITABLE_FIELDS = [
  'personality',
  'system_instructions',
  'speaking_style',
  'response_length',
  'allowed_topics',
  'recommendation_rules',
  'scarcity_rules',
  'catalogue_rules',
  'listening_memory_rules',
  'session_rules',
  'audio_context_rules',
  'safety_rules',
  'failure_messages',
  'voice_provider',
  'voice_model',
  'voice_settings'
];

const JSON_FIELDS = [
  'allowed_topics',
  'recommendation_rules',
  'scarcity_rules',
  'catalogue_rules',
  'listening_memory_rules',
  'session_rules',
  'audio_context_rules',
  'safety_rules',
  'failure_messages',
  'voice_settings'
];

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

  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(supplied);

  if (expectedBuffer.length !== suppliedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(
    expectedBuffer,
    suppliedBuffer
  );
}

function safePublicConfig(config) {
  return {
    speaking_style: config.speaking_style,
    response_length: config.response_length,
    voice_provider: config.voice_provider,
    voice_model: config.voice_model
  };
}

function validateUpdates(updates) {
  if (
    !updates ||
    typeof updates !== 'object' ||
    Array.isArray(updates)
  ) {
    return 'Updates must be a valid object.';
  }

  const fields = Object.keys(updates);

  if (fields.length === 0) {
    return 'No configuration changes were provided.';
  }

  for (const field of fields) {
    if (!EDITABLE_FIELDS.includes(field)) {
      return `The field "${field}" cannot be changed through this endpoint.`;
    }
  }

  if (
    updates.response_length !== undefined &&
    !['short', 'medium', 'long'].includes(
      updates.response_length
    )
  ) {
    return 'Response length must be short, medium or long.';
  }

  if (
    updates.voice_provider !== undefined &&
    updates.voice_provider !== 'cartesia'
  ) {
    return 'The supported voice provider is Cartesia.';
  }

  const textLimits = {
    personality: 5000,
    system_instructions: 12000,
    speaking_style: 1000,
    voice_model: 100
  };

  for (const [field, maxLength] of Object.entries(textLimits)) {
    if (updates[field] !== undefined) {
      const value = updates[field];

      if (
        value !== null &&
        (
          typeof value !== 'string' ||
          value.length > maxLength
        )
      ) {
        return `${field} must be text with at most ${maxLength} characters.`;
      }

      if (
        field !== 'voice_model' &&
        (!value || typeof value !== 'string' || !value.trim())
      ) {
        return `${field} cannot be empty.`;
      }
    }
  }

  for (const field of JSON_FIELDS) {
    if (updates[field] === undefined) continue;

    const value = updates[field];

    if (
      !value ||
      typeof value !== 'object' ||
      (field === 'allowed_topics'
        ? !Array.isArray(value)
        : Array.isArray(value))
    ) {
      return `${field} has an invalid format.`;
    }
  }

  if (updates.voice_settings !== undefined) {
    const settings = updates.voice_settings;

    if (JSON.stringify(settings).length > 5000) {
      return 'Voice settings are too large.';
    }
  }

  if (updates.failure_messages !== undefined) {
    const messages = updates.failure_messages;

    for (const value of Object.values(messages)) {
      if (typeof value !== 'string' || value.length > 500) {
        return 'Each failure message must be text under 500 characters.';
      }
    }
  }

  return null;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (!process.env.SUPABASE_URL ||
      !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(500).json({
      error: 'The configuration service is not configured.'
    });
  }

  if (!['GET', 'PATCH'].includes(req.method)) {
    res.setHeader('Allow', 'GET, PATCH');

    return res.status(405).json({
      error: 'Method not allowed.'
    });
  }

  try {
    const isCreator = creatorAuthorized(req);

    if (req.method === 'PATCH' && !isCreator) {
      return res.status(401).json({
        error: 'Creator authorization required.'
      });
    }

    // Load the active DJ configuration.

    const { data: config, error: configError } = await supabase
      .from('dj_configuration')
      .select('*')
      .eq('is_active', true)
      .limit(1)
      .maybeSingle();

    if (configError) {
      console.error('DJ configuration error:', configError.message);

      return res.status(500).json({
        error: 'Unable to load DJ configuration.'
      });
    }

    if (!config) {
      return res.status(404).json({
        error: 'No active DJ configuration was found.'
      });
    }

    // GET: public users receive safe settings.
    // Authorized Creators receive the full configuration.

    if (req.method === 'GET') {
      return res.status(200).json({
        configuration: isCreator
          ? config
          : safePublicConfig(config)
      });
    }

    // PATCH: only authorized Creators can update settings.

    const updates = req.body?.updates;

    const validationError = validateUpdates(updates);

    if (validationError) {
      return res.status(400).json({
        error: validationError
      });
    }

    const { data: updatedConfig, error: updateError } =
      await supabase
        .from('dj_configuration')
        .update({
          ...updates,
          updated_at: new Date().toISOString()
        })
        .eq('id', config.id)
        .select('*')
        .single();

    if (updateError) {
      console.error('DJ configuration update failed:', updateError.message);

      return res.status(500).json({
        error: 'Unable to update DJ configuration.'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'DJ configuration updated successfully.',
      configuration: updatedConfig
    });

  } catch (error) {
    console.error('DJ configuration backend error:', error.message);

    return res.status(500).json({
      error: 'The configuration service encountered an error.'
    });
  }
};
