module.exports = function detectHighCpa(context, config) {
  const targetCpa = context.targetCpa || config.target_cpa_default;

  return context.campaigns
    .filter((campaign) => campaign.cost_per_conversion > targetCpa && campaign.conversions > 0)
    .map((campaign) => {
      const ratio = campaign.cost_per_conversion / targetCpa;
      const severity = ratio >= 3 ? 5 : ratio >= 2 ? 4 : 3;

      return {
        customer_id: context.customerId,
        campaign_id: campaign.campaign_id,
        insight_type: "high_cpa",
        severity,
        metric_snapshot: {
          cost: campaign.cost,
          conversions: campaign.conversions,
          cost_per_conversion: campaign.cost_per_conversion,
          target_cpa: targetCpa
        },
        reason: `CPA ${campaign.cost_per_conversion.toFixed(2)} is above target ${targetCpa.toFixed(2)}.`,
        recommended_action: [
          { type: "reduce_bid", priority: 1 },
          { type: "tighten_targeting", priority: 2 }
        ]
      };
    });
};
