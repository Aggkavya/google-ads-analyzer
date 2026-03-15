module.exports = function detectKeywordCannibalization(context, config) {
  const groups = new Map();

  context.keywords.forEach((keyword) => {
    const normalized = String(keyword.keyword_text || "").trim().toLowerCase();
    if (!normalized) {
      return;
    }
    const key = `${keyword.campaign_id}:${normalized}`;
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key).push(keyword);
  });

  const findings = [];
  for (const [, items] of groups) {
    if (items.length < 2) {
      continue;
    }

    const totalClicks = items.reduce((sum, item) => sum + item.clicks, 0);
    const dominant = items.filter((item) => item.clicks / Math.max(totalClicks, 1) >= config.keyword_cannibalization_click_share);
    if (dominant.length >= 2) {
      findings.push({
        customer_id: context.customerId,
        campaign_id: items[0].campaign_id,
        insight_type: "keyword_cannibalization",
        severity: 3,
        metric_snapshot: {
          keyword_text: items[0].keyword_text,
          competing_keywords: dominant.map((item) => ({
            keyword_id: item.keyword_id,
            clicks: item.clicks,
            match_type: item.match_type
          }))
        },
        reason: `Multiple keywords are competing for the same query cluster: ${items[0].keyword_text}.`,
        recommended_action: [
          { type: "consolidate_keywords", priority: 1 },
          { type: "add_negative_cross_match", priority: 2 }
        ]
      });
    }
  }

  return findings;
};
