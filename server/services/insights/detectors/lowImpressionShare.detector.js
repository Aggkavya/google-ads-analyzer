module.exports = function detectLowImpressionShare(context, config) {
  return context.campaigns
    .filter((campaign) => campaign.impression_share !== null && campaign.impression_share < config.impression_share_threshold)
    .map((campaign) => ({
      customer_id: context.customerId,
      campaign_id: campaign.campaign_id,
      insight_type: "low_impression_share",
      severity: campaign.impression_share < config.impression_share_threshold * 0.6 ? 4 : 3,
      metric_snapshot: {
        impression_share: campaign.impression_share,
        threshold: config.impression_share_threshold,
        budget_lost: campaign.cost >= (campaign.budget_micros || 0) / 1_000_000
      },
      reason: `Impression share ${campaign.impression_share.toFixed(4)} is below threshold ${config.impression_share_threshold.toFixed(2)}.`,
      recommended_action: [
        { type: "increase_budget", priority: 1 },
        { type: "improve_ad_rank", priority: 2 }
      ]
    }));
};
