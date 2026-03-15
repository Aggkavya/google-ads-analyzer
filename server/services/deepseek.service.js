const { createHash } = require("crypto");
const { deepseek, deepseekEnabled, insightsConfig } = require("../config/env");
const { deepseekCallsTotal } = require("./monitoring.service");

function hashPayload(payload) {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

class DeepSeekService {
  constructor() {
    this.cache = new Map();
  }

  isEnabled() {
    return deepseekEnabled && insightsConfig.deepseek_enabled !== false && Boolean(deepseek.apiKey);
  }

  buildNarrativePrompt(payload) {
    return [
      `Account: ${payload.account_name}`,
      `Date range: ${payload.start_date} to ${payload.end_date}`,
      `Target CPA: ${payload.target_cpa}`,
      `Estimated wasted spend: ${payload.estimated_wasted_spend}`,
      `Grouped counts: ${JSON.stringify(payload.grouped_counts)}`,
      `Top validated actions: ${JSON.stringify(payload.top_recommendations)}`,
      "",
      "Instructions:",
      "- Summarize only the validated optimization opportunities provided.",
      "- Do not invent new recommendations or tactics beyond the supplied actions.",
      "- Write a concise executive summary suitable for a client-facing performance marketing report.",
      "- Mention waste control, scale opportunities, and the most important targeting changes."
    ].join("\n");
  }

  async request(payload, signal) {
    const response = await fetch(`${deepseek.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${deepseek.apiKey}`,
        "Content-Type": "application/json"
      },
      signal,
      body: JSON.stringify(payload)
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.error?.message || `DeepSeek request failed (${response.status})`);
    }

    return data;
  }

  async generateNarrative(payload) {
    if (!this.isEnabled()) {
      return null;
    }

    const cacheKey = hashPayload(payload);
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    deepseekCallsTotal.inc();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
      const data = await this.request({
        model: deepseek.model,
        messages: [
          {
            role: "system",
            content:
              "You are a senior PPC strategist. Summarize validated Google Ads recommendations for an executive audience. Never invent recommendations."
          },
          {
            role: "user",
            content: this.buildNarrativePrompt(payload)
          }
        ],
        temperature: 0.2
      }, controller.signal);

      const text = data?.choices?.[0]?.message?.content || "";
      if (!text.trim()) {
        return null;
      }

      this.cache.set(cacheKey, {
        value: text,
        expiresAt: Date.now() + 15 * 60 * 1000
      });
      return text;
    } finally {
      clearTimeout(timeout);
    }
  }
}

module.exports = new DeepSeekService();
