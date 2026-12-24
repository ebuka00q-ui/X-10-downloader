
module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.CEREBRAS_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "CEREBRAS_API_KEY is missing. Check Vercel settings and redeploy."
    });
  }

  try {
    const messages = req.body?.messages;

    if (!Array.isArray(messages) || messages.length < 1 || messages.length > 30) {
      return res.status(400).json({ error: "Invalid messages." });
    }

    const allowedRoles = ["system", "user", "assistant"];

    for (const message of messages) {
      if (
        !message ||
        !allowedRoles.includes(message.role) ||
        typeof message.content !== "string" ||
        message.content.length > 12000
      ) {
        return res.status(400).json({ error: "Invalid message content." });
      }
    }

    const response = await fetch(
      "https://api.cerebras.ai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: "qwen-3.8-27b",
          messages,
          max_tokens: 700,
          temperature: 0.7,
          stream: false
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || "Cerebras request failed."
      });
    }

    const reply = data?.choices?.[0]?.message?.content;

    if (typeof reply !== "string" || !reply.trim()) {
      return res.status(502).json({
        error: "Cerebras returned no usable reply."
      });
    }

    return res.status(200).json({ reply: reply.trim() });

  } catch (error) {
    return res.status(500).json({
      error: error.message || "Backend error."
    });
  }
};
