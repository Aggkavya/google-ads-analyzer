const metricsIngestService = require("./etl/metrics.ingest");
const gaService = require("./ga.service");
const campaignMetricsModel = require("../models/campaignMetrics.model");
const adMetricsModel = require("../models/adMetrics.model");
const keywordMetricsModel = require("../models/keywordMetrics.model");
const insightsModel = require("../models/insights.model");
const { googleAds, insightsConfig, insightsEnabled } = require("../config/env");

const detectors = [
  require("./insights/detectors/lowCtr.detector"),
  require("./insights/detectors/highCpa.detector"),
  require("./insights/detectors/wastedSpend.detector"),
  require("./insights/detectors/lowQualityScore.detector"),
  require("./insights/detectors/lowImpressionShare.detector"),
  require("./insights/detectors/keywordCannibalization.detector"),
  require("./insights/detectors/anomalies.detector"),
  require("./insights/detectors/adSchedule.detector")
];

function toIsoDate(date) {
  return new Date(date).toISOString().slice(0, 10);
}

function buildDefaultRange(windowDays) {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - (windowDays - 1));
  return {
    startDate: toIsoDate(start),
    endDate: toIsoDate(end)
  };
}

function daysBetween(startDate, endDate) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diff = Math.round((end - start) / (24 * 60 * 60 * 1000));
  return Math.max(diff + 1, 1);
}

function aggregateByCampaign(rows) {
  const grouped = new Map();

  rows.forEach((row) => {
    const current = grouped.get(row.campaign_id) || {
      customer_id: row.customer_id,
      campaign_id: row.campaign_id,
      campaign_name: row.campaign_name,
      channel_type: row.channel_type,
      impressions: 0,
      clicks: 0,
      cost_micros: 0,
      cost: 0,
      conversions: 0,
      impression_share_values: [],
      budget_micros: row.budget_micros || 0
    };

    current.impressions += Number(row.impressions || 0);
    current.clicks += Number(row.clicks || 0);
    current.cost_micros += Number(row.cost_micros || 0);
    current.cost += Number(row.cost || 0);
    current.conversions += Number(row.conversions || 0);
    current.budget_micros = row.budget_micros || current.budget_micros;
    if (row.impression_share !== null && row.impression_share !== undefined) {
      current.impression_share_values.push(Number(row.impression_share));
    }

    grouped.set(row.campaign_id, current);
  });

  return [...grouped.values()].map((campaign) => ({
    ...campaign,
    ctr: campaign.clicks / Math.max(campaign.impressions, 1),
    cpc: campaign.cost / Math.max(campaign.clicks, 1),
    conversion_rate: campaign.conversions / Math.max(campaign.clicks, 1),
    cost_per_conversion: campaign.conversions ? campaign.cost / campaign.conversions : campaign.cost,
    impression_share: campaign.impression_share_values.length
      ? campaign.impression_share_values.reduce((sum, value) => sum + value, 0) / campaign.impression_share_values.length
      : null
  }));
}

class InsightsEngine {
  async loadContext(customerId, startDate, endDate, overrides = {}) {
    const resolvedCustomerId = Number(customerId || googleAds.customerId);
    const range = {
      startDate,
      endDate
    };

    await metricsIngestService.runIngest({
      customerId: resolvedCustomerId,
      ...range,
      cadence: "on_demand"
    });

    const [campaignRows, adRows, keywordRows, deviceSegments, locationSegments, hourlyPerformance, searchTerms] = await Promise.all([
      campaignMetricsModel.getByCustomerRange(resolvedCustomerId, startDate, endDate),
      adMetricsModel.getByCustomerRange(resolvedCustomerId, startDate, endDate),
      keywordMetricsModel.getByCustomerRange(resolvedCustomerId, startDate, endDate),
      gaService.fetchDeviceSegments({ customerId: resolvedCustomerId, startDate, endDate }),
      gaService.fetchLocationSegments({ customerId: resolvedCustomerId, startDate, endDate }),
      gaService.fetchHourlyPerformance({ customerId: resolvedCustomerId, startDate, endDate }),
      gaService.fetchSearchTermMetrics({ customerId: resolvedCustomerId, startDate, endDate })
    ]);

    return {
      customerId: resolvedCustomerId,
      startDate,
      endDate,
      rangeDays: daysBetween(startDate, endDate),
      targetCpa: overrides.target_cpa || insightsConfig.target_cpa_default,
      config: {
        ...insightsConfig,
        ...overrides
      },
      campaignRows,
      adMetrics: adRows,
      keywordMetrics: keywordRows,
      campaigns: aggregateByCampaign(campaignRows),
      keywords: keywordRows.map((row) => ({
        ...row,
        ctr: Number(row.clicks || 0) / Math.max(Number(row.impressions || 0), 1),
        cpc: Number(row.cost_micros || 0) / 1_000_000 / Math.max(Number(row.clicks || 0), 1),
        cost: Number(row.cost_micros || 0) / 1_000_000,
        conversion_rate: Number(row.conversions || 0) / Math.max(Number(row.clicks || 0), 1),
        cost_per_conversion: Number(row.conversions || 0)
          ? Number(row.cost_micros || 0) / 1_000_000 / Number(row.conversions)
          : Number(row.cost_micros || 0) / 1_000_000
      })),
      ads: adRows.map((row) => ({
        ...row,
        ctr: Number(row.clicks || 0) / Math.max(Number(row.impressions || 0), 1),
        cost: Number(row.cost_micros || 0) / 1_000_000,
        conversion_rate: Number(row.conversions || 0) / Math.max(Number(row.clicks || 0), 1)
      })),
      deviceSegments,
      locationSegments,
      hourlyPerformance,
      searchTerms
    };
  }

  async runAll(customerId, options = {}) {
    if (!insightsEnabled) {
      return [];
    }

    const range = buildDefaultRange(options.windowDays || insightsConfig.schedule_analysis_window_days);
    const context = await this.loadContext(
      customerId,
      options.startDate || range.startDate,
      options.endDate || range.endDate,
      options.configOverrides || {}
    );

    const insightCandidates = detectors.flatMap((detector) => detector(context, context.config));
    const persisted = await insightsModel.createMany(insightCandidates);

    return {
      range: {
        startDate: context.startDate,
        endDate: context.endDate
      },
      context,
      metrics: {
        campaigns: context.campaigns,
        ads: context.ads,
        keywords: context.keywords,
        deviceSegments: context.deviceSegments,
        locationSegments: context.locationSegments,
        hourlyPerformance: context.hourlyPerformance,
        searchTerms: context.searchTerms
      },
      insights: persisted
    };
  }
}

module.exports = new InsightsEngine();
