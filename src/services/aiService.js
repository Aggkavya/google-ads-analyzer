const { ai } = require("../config/env");

class AiService {
  isConfigured() {
    return ai.provider === "deepseek" && Boolean(ai.apiKey);
  }

  async getInsightRecommendations(context) {
    if (!this.isConfigured()) {
      return [];
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    const prompt = [
      "You are a PPC strategist creating concise client-safe recommendations.",
      "Return strict JSON with shape:",
      '{"recommendations":[{"title":"string","detail":"string","priority":"high|medium|low"}]}',
      "Use only the provided data. Do not invent metrics.",
      "Focus on underperforming ads/campaigns, wasted spend, budget reallocation, geo/device opportunities, and next actions.",
      "Limit to 5 recommendations.",
      "",
      JSON.stringify(context)
    ].join("\n");

    try {
      const response = await fetch(`${ai.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${ai.apiKey}`,
          "Content-Type": "application/json"
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: ai.model,
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content: "You output valid JSON only."
            },
            {
              role: "user",
              content: prompt
            }
          ]
        })
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload?.error?.message || `AI request failed (${response.status}).`);
      }

      const content = payload?.choices?.[0]?.message?.content;
      if (!content) {
        return [];
      }

      const parsed = JSON.parse(content);
      return Array.isArray(parsed.recommendations) ? parsed.recommendations : [];
    } finally {
      clearTimeout(timeout);
    }
  }
}

module.exports = new AiService();
