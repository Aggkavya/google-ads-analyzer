module.exports = function detectLowCtr(context, config) {
  return context.campaigns
    .filter((campaign) => {
      const threshold = campaign.channel_type === "Display" ? config.ctr_threshold_display : config.ctr_threshold_search;
      return campaign.ctr < threshold && campaign.impressions >= config.min_impr_for_ctr_check;
    })
    .map((campaign) => {
      const threshold = campaign.channel_type === "Display" ? config.ctr_threshold_display : config.ctr_threshold_search;
      const severity = campaign.ctr < threshold * 0.5 ? 5 : 4;

      return {
        customer_id: context.customerId,
        campaign_id: campaign.campaign_id,
        insight_type: "low_ctr",
        severity,
        metric_snapshot: {
          impressions: campaign.impressions,
          clicks: campaign.clicks,
          ctr: campaign.ctr,
          threshold
        },
        reason: `CTR ${campaign.ctr.toFixed(4)} is below threshold ${threshold.toFixed(4)} for ${campaign.channel_type || "Search"}.`,
        recommended_action: [
          { type: "rewrite_ad", priority: 1 },
          { type: "add_ad_extension", priority: 2 }
        ]
      };
    });
};
