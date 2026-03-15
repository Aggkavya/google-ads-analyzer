const googleAdsService = require("./googleAdsService");
const insightService = require("./insightService");

const exportsConfig = [
  {
    id: "campaigns-csv",
    label: "Export campaign CSV",
    endpoint: "/api/exports/campaigns.csv",
    type: "csv"
  },
  {
    id: "dashboard-json",
    label: "Export dashboard JSON",
    endpoint: "/api/exports/dashboard.json",
    type: "json"
  },
  {
    id: "client-pdf",
    label: "Client PDF Report",
    endpoint: "/api/reports/client.pdf",
    type: "pdf"
  }
];

function average(values) {
  const valid = values.filter((value) => Number.isFinite(value));
  if (!valid.length) {
    return null;
  }

  return valid.reduce((sum, value) => sum + value, 0) / valid.length;
}

class DashboardService {
  async getDashboardSnapshot() {
    const [
      summary,
      campaigns,
      trends,
      keywordPerformance,
      adPerformance,
      segments,
      qualityScoreReport,
      accountInfo,
      insights
    ] = await Promise.all([
      googleAdsService.getSummary(),
      googleAdsService.getCampaignPerformance(),
      googleAdsService.getTrendSeries(),
      googleAdsService.getKeywordPerformance(),
      googleAdsService.getAdPerformance(),
      googleAdsService.getSegmentPerformance(),
      googleAdsService.getQualityScoreReport(),
      googleAdsService.getAccountMetadata(),
      insightService.getInsights()
    ]);

    const budgetPacing = campaigns.map((campaign) => {
      const variance = campaign.spend - (campaign.budget || 0);
      let pacingStatus = "On pace";

      if (campaign.budget && campaign.spend > campaign.budget) {
        pacingStatus = "Overspending";
      } else if (campaign.budget && campaign.spend < campaign.budget * 0.5) {
        pacingStatus = "Underspending";
      }

      return {
        campaign: campaign.name,
        budget: campaign.budget,
        spend: campaign.spend,
        variance,
        pacingStatus,
        currencyCode: campaign.currencyCode || summary.currencyCode
      };
    });

    const summaryWithShare = {
      ...summary,
      impressionShare: summary.impressionShare ?? average(campaigns.map((campaign) => campaign.impressionShare))
    };

    return {
      summary: summaryWithShare,
      campaigns,
      trends,
      keywordPerformance,
      adPerformance,
      segments,
      qualityScoreReport,
      budgetPacing,
      accountInfo,
      insights,
      exports: exportsConfig,
      recommendations: await googleAdsService.getRecommendations(),
      alerts: []
    };
  }
}

module.exports = new DashboardService();
