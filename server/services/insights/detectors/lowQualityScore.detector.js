module.exports = function detectLowQualityScore(context, config) {
  return context.keywords
    .filter((keyword) => keyword.quality_score > 0 && keyword.quality_score <= config.quality_score_threshold)
    .map((keyword) => ({
      customer_id: context.customerId,
      campaign_id: keyword.campaign_id,
      keyword_id: keyword.keyword_id,
      insight_type: "low_quality_score",
      severity: keyword.quality_score <= 2 ? 5 : 3,
      metric_snapshot: {
        keyword_text: keyword.keyword_text,
        quality_score: keyword.quality_score
      },
      reason: `Keyword ${keyword.keyword_text} has quality score ${keyword.quality_score}.`,
      recommended_action: [
        { type: "improve_landing_page", priority: 1 },
        { type: "split_keyword_group", priority: 2 }
      ]
    }));
};
