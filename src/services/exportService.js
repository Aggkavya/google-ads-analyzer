const dashboardService = require("./dashboardService");

function escapeCsv(value) {
  const stringValue = String(value ?? "");
  if (stringValue.includes(",") || stringValue.includes('"') || stringValue.includes("\n")) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }

  return stringValue;
}

class ExportService {
  async getCampaignCsv() {
    const dashboard = await dashboardService.getDashboardSnapshot();
    const headers = [
      "campaign",
      "status",
      "spend",
      "clicks",
      "conversions",
      "ctr",
      "cpa",
      "roas",
      "quality_score",
      "impression_share",
      "budget",
      "budget_used_pct",
      "channel"
    ];

    const rows = dashboard.campaigns.map((campaign) => [
      campaign.name,
      campaign.status,
      campaign.spend,
      campaign.clicks,
      campaign.conversions,
      campaign.ctr,
      campaign.cpa ?? "",
      campaign.roas,
      campaign.qualityScore,
      campaign.impressionShare,
      campaign.budget,
      campaign.budgetUsedPct,
      campaign.channel
    ]);

    return [headers, ...rows].map((row) => row.map(escapeCsv).join(",")).join("\n");
  }

  async getDashboardJson() {
    return dashboardService.getDashboardSnapshot();
  }
}

module.exports = new ExportService();
