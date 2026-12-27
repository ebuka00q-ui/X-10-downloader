
export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({
      success: false,
      message: "Method not allowed. Use GET."
    });
  }

  const rawUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  const checks = {
    vercel: {
      status: "PASS",
      environment: process.env.VERCEL_ENV || "unknown",
      deployment: process.env.VERCEL_URL || "not provided"
    },
    supabase: {
      urlConfigured: Boolean(rawUrl),
      serviceRoleKeyConfigured: Boolean(serviceKey),
      connection: "NOT TESTED"
    }
  };

  if (!rawUrl || !serviceKey) {
    return res.status(200).json({
      success: false,
      checks,
      message: "Supabase environment variables are missing."
    });
  }

  let supabaseUrl;

  try {
    supabaseUrl = new URL(rawUrl);

    if (supabaseUrl.protocol !== "https:") {
      throw new Error("HTTPS is required.");
    }
  } catch {
    checks.supabase.connection = "INVALID URL";

    return res.status(200).json({
      success: false,
      checks,
      message: "SUPABASE_URL is invalid."
    });
  }

  checks.supabase.host = supabaseUrl.hostname;

  try {
    const response = await fetch(
      `${supabaseUrl.origin}/rest/v1/`,
      {
        method: "GET",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          Accept: "application/openapi+json"
        },
        signal: AbortSignal.timeout(12000)
      }
    );

    checks.supabase.httpStatus = response.status;

    if (response.ok) {
      checks.supabase.connection = "PASS";

      return res.status(200).json({
        success: true,
        checks,
        message: "Supabase connection and API credentials accepted."
      });
    }

    checks.supabase.connection = "HTTP ERROR";

    return res.status(200).json({
      success: false,
      checks,
      message: "Supabase responded with an HTTP error.",
      supabaseStatus: response.status
    });

  } catch (error) {
    checks.supabase.connection = "CONNECTION ERROR";

    const cause = error.cause || {};

    return res.status(200).json({
      success: false,
      checks,
      message: "The Supabase request failed before an HTTP response.",
      diagnostic: {
        errorName: error.name || "Unknown",
        errorMessage: error.message || "No message",
        causeName: cause.name || "Not provided",
        causeCode: cause.code || "Not provided",
        causeMessage: cause.message || "Not provided"
      }
    });
  }
}
