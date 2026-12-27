
export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({
      success: false,
      message: "Method not allowed. Use GET."
    });
  }

  const checks = {
    vercel: {
      status: "PASS",
      environment: process.env.VERCEL_ENV || "unknown",
      deployment: process.env.VERCEL_URL || "not provided"
    },
    supabase: {
      urlConfigured: Boolean(process.env.SUPABASE_URL),
      serviceRoleKeyConfigured: Boolean(
        process.env.SUPABASE_SERVICE_ROLE_KEY
      ),
      connection: "NOT TESTED"
    }
  };

  const rawUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!rawUrl || !serviceKey) {
    checks.supabase.connection = "NOT TESTED";
    return res.status(200).json({
      success: false,
      checks,
      message: "One or more Supabase environment variables are missing."
    });
  }

  let supabaseUrl;

  try {
    supabaseUrl = new URL(rawUrl);

    if (supabaseUrl.protocol !== "https:") {
      throw new Error("Supabase URL must use HTTPS.");
    }
  } catch (error) {
    checks.supabase.connection = "INVALID URL";
    return res.status(200).json({
      success: false,
      checks,
      message: "SUPABASE_URL is not a valid HTTPS URL."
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
        signal: AbortSignal.timeout(10000)
      }
    );

    checks.supabase.httpStatus = response.status;

    if (response.ok) {
      checks.supabase.connection = "PASS";
      return res.status(200).json({
        success: true,
        checks,
        message:
          "Vercel reached Supabase and Supabase accepted the API credentials."
      });
    }

    checks.supabase.connection = "FAILED";

    let errorText = await response.text();

    // Never return credentials or authorization tokens.
    errorText = errorText
      .replace(/Bearer\s+\S+/gi, "Bearer [REDACTED]")
      .replace(/eyJ[A-Za-z0-9._-]+/g, "[REDACTED TOKEN]")
      .replace(/service_role/gi, "[REDACTED ROLE]")
      .slice(0, 500);

    return res.status(200).json({
      success: false,
      checks,
      message: "Supabase responded, but rejected or failed the request.",
      supabaseResponse: errorText
    });

  } catch (error) {
    checks.supabase.connection = "CONNECTION ERROR";

    return res.status(200).json({
      success: false,
      checks,
      message:
        error.name === "TimeoutError"
          ? "Supabase connection timed out."
          : "Vercel could not complete the Supabase request.",
      errorType: error.name || "UnknownError"
    });
  }
}
