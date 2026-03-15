const googleAdsService = require("./googleAdsService");
const insightService = require("./insightService");

function sortBySeverity(items) {
  const weight = {
    high: 3,
    medium: 2,
    low: 1
  };

  return items.sort((left, right) => (weight[right.severity] || 0) - (weight[left.severity] || 0));
}

class RecommendationService {
  async getRecommendations() {
    const [googleRecommendations, insights] = await Promise.all([
      googleAdsService.getRecommendations(),
      insightService.getInsights()
    ]);

    const aiRecommendations = insights.aiRecommendations.map((item, index) => ({
      id: `ai-${index}`,
      source: "DeepSeek",
      title: item.title,
      detail: item.detail,
      impact: item.priority === "high" ? "High potential impact" : "Opportunity identified from account data",
      priority: item.priority
    }));

    return [...googleRecommendations, ...aiRecommendations];
  }

  async getAlerts() {
    const [campaigns, keywords, segments] = await Promise.all([
      googleAdsService.getCampaignPerformance(),
      googleAdsService.getKeywordPerformance(),
      googleAdsService.getSegmentPerformance()
    ]);

    const alerts = [];

    campaigns.forEach((campaign) => {
      if (campaign.spend > 0 && campaign.conversions === 0) {
        alerts.push({
          id: `campaign-zero-conv-${campaign.id}`,
          severity: "high",
          category: "Wasted spend",
          message: `${campaign.name} has spend but no conversions in the last 30 days.`
        });
      } else if (campaign.cpa && campaign.cpa > 100) {
        alerts.push({
          id: `campaign-high-cpa-${campaign.id}`,
          severity: "medium",
          category: "CPA drift",
          message: `${campaign.name} CPA is elevated at ${campaign.cpa.toFixed(2)}.`
        });
      }
    });

    keywords
      .filter((keyword) => keyword.status === "Wasted spend" || keyword.qualityScore <= 5)
      .slice(0, 2)
      .forEach((keyword) => {
        alerts.push({
          id: `keyword-${keyword.keyword}`,
          severity: keyword.status === "Wasted spend" ? "high" : "medium",
          category: "Keyword issue",
          message: `${keyword.keyword} in ${keyword.campaign} needs review.`
        });
      });

    const weakestGeo = [...segments.geographies].sort((left, right) => left.conversionRate - right.conversionRate)[0];
    if (weakestGeo && weakestGeo.conversionRate > 0) {
      alerts.push({
        id: `geo-${weakestGeo.name}`,
        severity: "medium",
        category: "Geo efficiency",
        message: `${weakestGeo.name} has the lowest conversion rate in the current geography split.`
      });
    }

    return sortBySeverity(alerts).slice(0, 6);
  }

  async buildAiContext() {
    const insights = await insightService.getInsights();

    return {
      executiveSummary: insights.executiveSummary,
      campaigns: insights.underperformingCampaigns,
      keywordFlags: insights.underperformingKeywords,
      segmentFlags: {
        geographies: insights.geoIssues,
        opportunities: insights.opportunities
      }
    };
  }
}

module.exports = new RecommendationService();
