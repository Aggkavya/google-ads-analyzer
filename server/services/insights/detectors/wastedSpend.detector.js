module.exports = function detectWastedSpend(context, config) {
  const findings = [];

  context.campaigns.forEach((campaign) => {
    if (campaign.conversions === 0 && campaign.cost > config.wasted_spend_min) {
      findings.push({
        customer_id: context.customerId,
        campaign_id: campaign.campaign_id,
        insight_type: "wasted_spend",
        severity: 5,
        metric_snapshot: {
          spend: campaign.cost,
          conversions: campaign.conversions,
          clicks: campaign.clicks
        },
        reason: `Spend ${campaign.cost.toFixed(2)} with zero conversions.`,
        recommended_action: [
          { type: "pause_campaign", priority: 1 },
          { type: "review_search_terms", priority: 2 }
        ]
      });
    }
  });

  context.keywords.forEach((keyword) => {
    if (keyword.conversions === 0 && keyword.cost > config.high_spend_keyword_min) {
      findings.push({
        customer_id: context.customerId,
        campaign_id: keyword.campaign_id,
        keyword_id: keyword.keyword_id,
        insight_type: "wasted_spend",
        severity: 4,
        metric_snapshot: {
          keyword_text: keyword.keyword_text,
          spend: keyword.cost,
          clicks: keyword.clicks
        },
        reason: `Keyword ${keyword.keyword_text} has spend ${keyword.cost.toFixed(2)} with zero conversions.`,
        recommended_action: [
          { type: "pause_keyword", priority: 1 },
          { type: "add_negative_keyword", priority: 2 }
        ]
      });
    }
  });

  return findings;
};
