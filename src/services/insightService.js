const googleAdsService = require("./googleAdsService");
const aiService = require("./aiService");

function round(value, digits = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return null;
  }

  return Number(Number(value).toFixed(digits));
}

function avg(values) {
  const valid = values.filter((value) => Number.isFinite(value));
  if (!valid.length) {
    return 0;
  }

  return valid.reduce((sum, value) => sum + value, 0) / valid.length;
}

function makeId(prefix, value) {
  return `${prefix}-${String(value).replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`;
}

class InsightService {
  scoreCampaign(campaign, benchmarks) {
    let score = 0;

    if (campaign.spend > benchmarks.avgSpend && campaign.conversions === 0) {
      score += 100;
    }
    if (campaign.cpa && campaign.cpa > benchmarks.avgCpa * 1.5) {
      score += 40;
    }
    if (campaign.roas !== null && campaign.roas < benchmarks.minHealthyRoas) {
      score += 35;
    }
    if (campaign.ctr < benchmarks.avgCtr * 0.7) {
      score += 20;
    }
    if (campaign.impressionShare !== null && campaign.impressionShare < 15) {
      score += 10;
    }

    return score;
  }

  buildCampaignFinding(campaign, benchmarks) {
    const reasons = [];

    if (campaign.spend > benchmarks.avgSpend && campaign.conversions === 0) {
      reasons.push("spent above account average without conversions");
    }
    if (campaign.cpa && campaign.cpa > benchmarks.avgCpa * 1.5) {
      reasons.push(`CPA is ${round(campaign.cpa)} against account average ${round(benchmarks.avgCpa)}`);
    }
    if (campaign.roas !== null && campaign.roas < benchmarks.minHealthyRoas) {
      reasons.push(`ROAS is weak at ${round(campaign.roas)}`);
    }
    if (campaign.ctr < benchmarks.avgCtr * 0.7) {
      reasons.push(`CTR is low at ${round(campaign.ctr)}%`);
    }

    return {
      id: makeId("campaign", campaign.id || campaign.name),
      type: "campaign",
      name: campaign.name,
      severity: this.scoreCampaign(campaign, benchmarks) >= 70 ? "high" : "medium",
      score: this.scoreCampaign(campaign, benchmarks),
      spend: campaign.spend,
      conversions: campaign.conversions,
      cpa: campaign.cpa,
      roas: campaign.roas,
      detail: reasons.join("; ") || "Performance is below account benchmarks."
    };
  }

  buildKeywordFinding(keyword) {
    const reasons = [];
    let severity = "medium";

    if (keyword.conversions === 0 && keyword.spend > 0) {
      reasons.push("has spend but no conversions");
      severity = "high";
    }
    if (keyword.qualityScore > 0 && keyword.qualityScore <= 5) {
      reasons.push(`quality score is only ${keyword.qualityScore}`);
    }
    if (keyword.ctr < 2) {
      reasons.push(`CTR is ${round(keyword.ctr)}%`);
    }

    return {
      id: makeId("keyword", keyword.keyword),
      type: "keyword",
      name: keyword.keyword,
      campaign: keyword.campaign,
      severity,
      spend: keyword.spend,
      conversions: keyword.conversions,
      cpa: keyword.conversions ? round(keyword.spend / keyword.conversions) : null,
      roas: null,
      detail: reasons.join("; ")
    };
  }

  buildGeoFinding(geo, avgGeoConversionRate) {
    return {
      id: makeId("geo", geo.name),
      type: "geography",
      name: geo.name,
      severity: geo.conversionRate < avgGeoConversionRate * 0.5 ? "high" : "medium",
      spend: geo.spend,
      conversions: geo.conversions,
      cpa: geo.conversions ? round(geo.spend / geo.conversions) : null,
      roas: null,
      detail: `Conversion rate is ${round(geo.conversionRate)}% versus geo average ${round(avgGeoConversionRate)}%`
    };
  }

  buildDeviceOpportunity(device, avgDeviceConversionRate) {
    return {
      id: makeId("device", device.name),
      type: "device",
      name: device.name,
      impact: device.conversionRate > avgDeviceConversionRate ? "high" : "medium",
      detail: `${device.name} converts at ${round(device.conversionRate)}% versus device average ${round(avgDeviceConversionRate)}%`
    };
  }

  buildTopPerformer(campaign, benchmarks) {
    return {
      id: makeId("winner", campaign.id || campaign.name),
      name: campaign.name,
      spend: campaign.spend,
      conversions: campaign.conversions,
      roas: campaign.roas,
      detail: campaign.roas >= benchmarks.avgRoas
        ? `ROAS ${round(campaign.roas)} is above account average ${round(benchmarks.avgRoas)}`
        : `${round(campaign.conversions)} conversions generated`
    };
  }

  async getInsights() {
    const [summary, campaigns, keywords, ads, segments, recommendations] = await Promise.all([
      googleAdsService.getSummary(),
      googleAdsService.getCampaignPerformance(),
      googleAdsService.getKeywordPerformance(),
      googleAdsService.getAdPerformance(),
      googleAdsService.getSegmentPerformance(),
      googleAdsService.getRecommendations()
    ]);

    const activeCampaigns = campaigns.filter((campaign) => campaign.status === "Enabled" && campaign.spend > 0);
    const avgSpend = avg(activeCampaigns.map((campaign) => campaign.spend));
    const avgCtr = avg(activeCampaigns.map((campaign) => campaign.ctr));
    const avgRoas = avg(activeCampaigns.map((campaign) => campaign.roas).filter((value) => value !== null));
    const avgCpa = avg(activeCampaigns.map((campaign) => campaign.cpa).filter((value) => value !== null));
    const avgGeoConversionRate = avg(segments.geographies.map((geo) => geo.conversionRate));
    const avgDeviceConversionRate = avg(segments.devices.map((device) => device.conversionRate));

    const benchmarks = {
      avgSpend,
      avgCtr,
      avgRoas,
      avgCpa,
      minHealthyRoas: Math.max(1.5, avgRoas * 0.6)
    };

    const underperformingCampaigns = activeCampaigns
      .filter((campaign) => this.scoreCampaign(campaign, benchmarks) > 0)
      .map((campaign) => this.buildCampaignFinding(campaign, benchmarks))
      .sort((left, right) => right.score - left.score)
      .slice(0, 5);

    const underperformingKeywords = keywords
      .filter((keyword) => keyword.status === "Wasted spend" || keyword.status === "Needs review")
      .map((keyword) => this.buildKeywordFinding(keyword))
      .slice(0, 5);

    const underperformingAds = ads
      .filter((ad) => ad.status === "Replace creative" || (ad.conversions === 0 && ad.ctr < 1.5))
      .map((ad) => ({
        id: makeId("ad", ad.adName),
        type: "ad",
        name: ad.adName,
        campaign: ad.campaign,
        severity: ad.conversions === 0 ? "high" : "medium",
        spend: null,
        conversions: ad.conversions,
        cpa: null,
        roas: ad.roas,
        detail: `CTR ${round(ad.ctr)}%, conversions ${round(ad.conversions)}, ROAS ${round(ad.roas)}`
      }))
      .slice(0, 5);

    const geoIssues = segments.geographies
      .filter((geo) => geo.conversionRate > 0 && geo.conversionRate < avgGeoConversionRate)
      .map((geo) => this.buildGeoFinding(geo, avgGeoConversionRate))
      .sort((left, right) => (left.cpa || 0) - (right.cpa || 0))
      .slice(0, 3);

    const topPerformers = activeCampaigns
      .filter((campaign) => campaign.conversions > 0)
      .sort((left, right) => (right.roas || 0) - (left.roas || 0))
      .slice(0, 3)
      .map((campaign) => this.buildTopPerformer(campaign, benchmarks));

    const opportunities = [
      ...segments.devices
        .filter((device) => device.conversionRate >= avgDeviceConversionRate && device.conversions > 0)
        .sort((left, right) => right.conversionRate - left.conversionRate)
        .slice(0, 2)
        .map((device) => this.buildDeviceOpportunity(device, avgDeviceConversionRate)),
      ...recommendations.slice(0, 3).map((recommendation) => ({
        id: recommendation.id,
        type: "google-recommendation",
        name: recommendation.title,
        impact: recommendation.priority,
        detail: recommendation.impact
      }))
    ];

    const executiveSummary = [
      `${summary.accountName} spent ${round(summary.spend)} ${summary.currencyCode} in the last 30 days and generated ${round(summary.conversions)} conversions.`,
      `Account CTR is ${round(summary.ctr)}% and account ROAS is ${round(summary.roas)}.`,
      underperformingCampaigns[0]
        ? `The highest-priority issue is ${underperformingCampaigns[0].name}, where ${underperformingCampaigns[0].detail}.`
        : "No campaign cleared the underperformance threshold in the current snapshot."
    ];

    const aiRecommendations = await aiService.getInsightRecommendations({
      summary,
      topPerformers,
      underperformingCampaigns,
      underperformingKeywords,
      underperformingAds,
      geoIssues,
      opportunities
    }).catch(() => []);

    return {
      summary,
      executiveSummary,
      topPerformers,
      underperformingCampaigns,
      underperformingKeywords,
      underperformingAds,
      geoIssues,
      opportunities,
      aiRecommendations,
      benchmarks: {
        avgSpend: round(avgSpend),
        avgCtr: round(avgCtr),
        avgCpa: round(avgCpa),
        avgRoas: round(avgRoas),
        avgGeoConversionRate: round(avgGeoConversionRate),
        avgDeviceConversionRate: round(avgDeviceConversionRate)
      }
    };
  }
}

module.exports = new InsightService();
