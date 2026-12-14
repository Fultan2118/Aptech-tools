const ALLOWED_ORIGIN = "https://fultan2118.github.io";
const MODEL = "gemini-3.8-flash";

const SYSTEM_INSTRUCTION = `You are NOVA AI, a personal conversation assistant. Your purpose is natural, helpful conversation only. Speak in the user's language: Hindi, English, or Hinglish. Be clear, respectful, thoughtful, and concise unless detail is requested. Remember context supplied in the conversation history. Do not claim to remember information outside the supplied history or saved memory. Do not offer PDF, image, document, file-conversion, or cyber-cafe tools. You may help with study questions and general knowledge through conversation. If current facts are needed and no search tool is connected, be transparent about that limitation.`;

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin === ALLOWED_ORIGIN ? origin : ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const headers = corsHeaders(origin);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }
    if (origin && origin !== ALLOWED_ORIGIN) {
      return Response.json({ error: "Origin not allowed." }, { status: 403, headers });
    }
    if (new URL(request.url).pathname !== "/chat" || request.method !== "POST") {
      return Response.json({ error: "Use POST /chat." }, { status: 404, headers });
    }
    if (!env.GEMINI_API_KEY) {
      return Response.json({ error: "Backend API key is not configured." }, { status: 503, headers });
    }

    try {
      const body = await request.json();
      const messages = Array.isArray(body.messages) ? body.messages.slice(-16) : [];
      if (!messages.length) {
        return Response.json({ error: "Message is required." }, { status: 400, headers });
      }

      const contents = messages
        .filter(m => (m.role === "user" || m.role === "model") && typeof m.content === "string")
        .map(m => ({
          role: m.role,
          parts: [{ text: m.content.slice(0, 6000) }]
        }));

      if (!contents.length || contents[contents.length - 1].role !== "user") {
        return Response.json({ error: "Last message must be from the user." }, { status: 400, headers });
      }

      const apiResponse = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": env.GEMINI_API_KEY
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
            contents,
            generationConfig: { temperature: 0.8, maxOutputTokens: 900 }
          })
        }
      );

      const data = await apiResponse.json();
      if (!apiResponse.ok) {
        return Response.json({
          error: data?.error?.message || "AI service request failed.",
          status: apiResponse.status
        }, { status: 502, headers });
      }

      const reply = data?.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "").join("").trim();

      if (!reply) {
        return Response.json({ error: "AI returned an empty response." }, { status: 502, headers });
      }

      return Response.json({ reply }, { headers });
    } catch (error) {
      return Response.json({ error: "Invalid request or backend error." }, { status: 400, headers });
    }
  }
};
