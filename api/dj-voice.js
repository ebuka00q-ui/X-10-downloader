
const { createClient } = require('@supabase/supabase-js');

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

const CARTESIA_URL = 'https://api.cartesia.ai/tts/bytes';
const CARTESIA_VERSION = '2026-08-14';
const DEFAULT_MODEL = 'sonic-3.6';

function sendError(res, status, message) {
  return res.status(status).json({
    error: message
  });
}

function creatorAuthorized(req) {
  const crypto = require('crypto');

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

function cleanVoiceSettings(settings) {
  if (
    !settings ||
    typeof settings !== 'object' ||
    Array.isArray(settings)
  ) {
    return {};
  }

  const result = {};

  // Only allow supported numeric voice controls.
  if (
    typeof settings.speed === 'number' &&
    settings.speed >= 0.6 &&
    settings.speed <= 1.5
  ) {
    result.speed = settings.speed;
  }

  if (
    typeof settings.volume === 'number' &&
    settings.volume >= 0.5 &&
    settings.volume <= 2
  ) {
    result.volume = settings.volume;
  }

  return result;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');

    return sendError(res, 405, 'Method not allowed.');
  }

  const apiKey = process.env.CARTESIA_API_KEY;
  const voiceId = process.env.CARTESIA_VOICE_ID;

  if (!apiKey || !voiceId) {
    console.error('Cartesia credentials are missing.');

    return sendError(
      res,
      500,
      'The DJ voice service is not configured.'
    );
  }

  try {
    const body = req.body || {};
    const text = body.text;

    if (
      typeof text !== 'string' ||
      !text.trim() ||
      text.length > 5000
    ) {
      return sendError(
        res,
        400,
        'Please provide text between 1 and 5000 characters.'
      );
    }

    // Load voice settings from the active DJ configuration.
    // The actual voice ID remains controlled by Vercel.

    let model = DEFAULT_MODEL;
    let voiceSettings = {};

    try {
      const { data: config, error } = await supabase
        .from('dj_configuration')
        .select('voice_provider, voice_model, voice_settings')
        .eq('is_active', true)
        .limit(1)
        .maybeSingle();

      if (error) {
        console.error(
          'Voice configuration lookup failed:',
          error.message
        );
      } else if (config) {
        if (
          config.voice_provider &&
          config.voice_provider !== 'cartesia'
        ) {
          return sendError(
            res,
            503,
            'The configured DJ voice provider is unavailable.'
          );
        }

        if (
          typeof config.voice_model === 'string' &&
          config.voice_model.trim()
        ) {
          model = config.voice_model.trim();
        }

        voiceSettings = cleanVoiceSettings(
          config.voice_settings
        );
      }
    } catch (error) {
      console.error(
        'Voice configuration error:',
        error.message
      );
    }

    // Only the Creator may override approved voice settings.
    // The voice ID itself is never accepted from the browser.

    if (creatorAuthorized(req) && body.voiceSettings) {
      voiceSettings = cleanVoiceSettings(body.voiceSettings);
    }

    const controller = new AbortController();

    const timeout = setTimeout(() => {
      controller.abort();
    }, 30000);

    let response;

    try {
      response = await fetch(CARTESIA_URL, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Cartesia-Version': CARTESIA_VERSION,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model_id: model,
          transcript: text.trim(),
          voice: {
            id: voiceId
          },
          output_format: {
            container: 'mp3',
            sample_rate: 44100,
            bit_rate: 128000
          },
          generation_config: voiceSettings
        }),
        signal: controller.signal
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      const errorText = await response.text();

      console.error(
        'Cartesia API error:',
        response.status,
        errorText.slice(0, 1000)
      );

      let failureMessage =
        'I’m having trouble speaking right now, but you can still read my response.';

      try {
        const { data: config } = await supabase
          .from('dj_configuration')
          .select('failure_messages')
          .eq('is_active', true)
          .limit(1)
          .maybeSingle();

        if (
          typeof config?.failure_messages?.voice_error === 'string'
        ) {
          failureMessage = config.failure_messages.voice_error;
        }
      } catch (_) {
        // Keep the default voice failure message.
      }

      return sendError(
        res,
        502,
        failureMessage
      );
    }

    // Cartesia returns audio bytes, not JSON.

    const audioBuffer = Buffer.from(
      await response.arrayBuffer()
    );

    if (audioBuffer.length === 0) {
      return sendError(
        res,
        502,
        'The voice service returned empty audio.'
      );
    }

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', audioBuffer.length);
    res.setHeader('Content-Disposition', 'inline; filename="vic-sound-dj.mp3"');
    res.setHeader('Cache-Control', 'no-store');

    return res.status(200).send(audioBuffer);

  } catch (error) {
    console.error(
      'DJ voice backend error:',
      error.message
    );

    if (error.name === 'AbortError') {
      return sendError(
        res,
        504,
        'The DJ voice request took too long. Please try again.'
      );
    }

    return sendError(
      res,
      503,
      'I’m having trouble speaking right now, but you can still read my response.'
    );
  }
};
