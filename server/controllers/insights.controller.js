const insightsEngine = require("../services/insights.engine");
const recommendationsService = require("../services/recommendations.service");
const reportService = require("../services/report.service");
const campaignMetricsModel = require("../models/campaignMetrics.model");
const gaService = require("../services/ga.service");
const { insightRunsTotal } = require("../services/monitoring.service");
const { googleAds } = require("../config/env");
const objectiveProfiles = require("../config/objectives.config.json");

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function buildOverviewSummary(rows) {
  const totalSpend = rows.reduce((sum, row) => sum + Number(row.cost_micros || 0) / 1_000_000, 0);
  const totalConversions = rows.reduce((sum, row) => sum + Number(row.conversions || 0), 0);
  const totalClicks = rows.reduce((sum, row) => sum + Number(row.clicks || 0), 0);
  const totalImpressions = rows.reduce((sum, row) => sum + Number(row.impressions || 0), 0);

  return {
    totalSpend,
    totalConversions,
    avgCtr: totalClicks / Math.max(totalImpressions, 1),
    avgCpa: totalConversions ? totalSpend / totalConversions : 0,
    avgImpressionShare:
      rows.filter((row) => row.impression_share !== null && row.impression_share !== undefined).reduce(
        (sum, row) => sum + Number(row.impression_share || 0),
        0
      ) / Math.max(rows.filter((row) => row.impression_share !== null && row.impression_share !== undefined).length, 1),
    currencyCode: "INR"
  };
}

function groupTrend(rows) {
  const map = new Map();
  rows.forEach((row) => {
    const current = map.get(row.date) || {
      date: row.date,
      impressions: 0,
      clicks: 0,
      conversions: 0,
      cost: 0
    };
    current.impressions += Number(row.impressions || 0);
    current.clicks += Number(row.clicks || 0);
    current.conversions += Number(row.conversions || 0);
    current.cost += Number(row.cost_micros || 0) / 1_000_000;
    map.set(row.date, current);
  });
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function buildFallbackAccount(customerId) {
  return {
    customerId,
    accountName: "Google Ads Account",
    currencyCode: "INR",
    timeZone: "Asia/Kolkata"
  };
}

function normalizeObjective(value) {
  if (!value) {
    return "sales_conversions";
  }

  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^\w]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function resolveObjectiveProfile(value) {
  const key = normalizeObjective(value);
  const fallbackKey = objectiveProfiles[key] ? key : "sales_conversions";

  return {
    key: fallbackKey,
    ...objectiveProfiles[fallbackKey]
  };
}

function filterContextByCampaign(context, campaignId) {
  const id = String(campaignId);

  return {
    ...context,
    campaigns: context.campaigns.filter((item) => String(item.campaign_id) === id),
    keywords: context.keywords.filter((item) => String(item.campaign_id) === id),
    searchTerms: context.searchTerms.filter((item) => String(item.campaign_id) === id),
    deviceSegments: context.deviceSegments.filter((item) => String(item.campaign_id) === id),
    locationSegments: context.locationSegments.filter((item) => String(item.campaign_id) === id),
    hourlyPerformance: context.hourlyPerformance.filter((item) => String(item.campaign_id) === id)
  };
}

class InsightsController {
  async overview(req, res, next) {
    try {
      const customerId = req.query.customerId;
      const resolvedCustomerId = customerId || googleAds.customerId;
      const startDate = req.query.start;
      const endDate = req.query.end;
      const granularity = req.query.granularity || "campaign";
      const objectiveProfile = resolveObjectiveProfile(req.query.objective);

      const result = await insightsEngine.runAll(resolvedCustomerId, {
        startDate,
        endDate,
        configOverrides: objectiveProfile.thresholds
      });
      insightRunsTotal.inc();

      const [account, googleRecommendations] = await Promise.all([
        gaService.getAccountInfo(resolvedCustomerId).catch(() => buildFallbackAccount(resolvedCustomerId)),
        gaService.fetchRecommendations({ customerId: resolvedCustomerId }).catch(() => [])
      ]);

      const recentInsights = result.insights.slice(-20).reverse();
      const summary = buildOverviewSummary(result.metrics.campaigns.flatMap((campaign) => [
        {
          impressions: campaign.impressions,
          clicks: campaign.clicks,
          conversions: campaign.conversions,
          cost_micros: campaign.cost_micros,
          impression_share: campaign.impression_share
        }
      ]));
      const optimizationPlan = await recommendationsService.generatePlan({
        accountName: account.accountName,
        context: result.context
      });

      res.json({
        customerId: resolvedCustomerId,
        account,
        startDate: result.range.startDate,
        endDate: result.range.endDate,
        granularity,
        summary,
        recentInsights,
        objectiveProfile,
        campaigns: result.metrics.campaigns,
        estimatedWastedSpend: optimizationPlan.estimatedWastedSpend,
        wasteDetections: optimizationPlan.wasteDetections,
        optimizationGroups: optimizationPlan.grouped,
        aiNarrative: optimizationPlan.aiNarrative,
        googleRecommendations,
        ai: optimizationPlan.aiUsage
      });
    } catch (error) {
      next(error);
    }
  }

  async campaignDetail(req, res, next) {
    try {
      const customerId = req.query.customerId || req.headers["x-customer-id"];
      const resolvedCustomerId = customerId || googleAds.customerId;
      const { campaignId } = req.params;
      const startDate = req.query.start;
      const endDate = req.query.end;
      const objectiveProfile = resolveObjectiveProfile(req.query.objective);

      const engineResult = await insightsEngine.runAll(resolvedCustomerId, {
        startDate,
        endDate,
        configOverrides: objectiveProfile.thresholds
      });

      const [account, googleRecommendations] = await Promise.all([
        gaService.getAccountInfo(resolvedCustomerId).catch(() => buildFallbackAccount(resolvedCustomerId)),
        gaService.fetchRecommendations({ customerId: resolvedCustomerId }).catch(() => [])
      ]);

      const campaignRows = await campaignMetricsModel.getCampaignSeries(
        Number(resolvedCustomerId),
        Number(campaignId),
        engineResult.range.startDate,
        engineResult.range.endDate
      );
      const insights = engineResult.insights.filter((item) => String(item.campaign_id) === String(campaignId));
      const campaign = engineResult.metrics.campaigns.find(
        (item) => String(item.campaign_id) === String(campaignId)
      );
      const optimizationPlan = await recommendationsService.generatePlan({
        accountName: account.accountName,
        context: filterContextByCampaign(engineResult.context, campaignId)
      });

      const totalSpend = campaignRows.reduce((sum, row) => sum + Number(row.cost_micros || 0) / 1_000_000, 0);
      const totalConversions = campaignRows.reduce((sum, row) => sum + Number(row.conversions || 0), 0);
      const totalClicks = campaignRows.reduce((sum, row) => sum + Number(row.clicks || 0), 0);
      const totalImpressions = campaignRows.reduce((sum, row) => sum + Number(row.impressions || 0), 0);

      res.json({
        account,
        campaignId: Number(campaignId),
        campaignName: campaign?.campaign_name || `Campaign ${campaignId}`,
        metrics: {
          totalSpend,
          totalConversions,
          ctr: totalClicks / Math.max(totalImpressions, 1),
          cpa: totalConversions ? totalSpend / totalConversions : 0,
          impressions: totalImpressions,
          clicks: totalClicks
        },
        trendSeries: groupTrend(campaignRows),
        insights,
        objectiveProfile,
        recommendations: optimizationPlan.all,
        wasteDetections: optimizationPlan.wasteDetections,
        groupedRecommendations: optimizationPlan.grouped,
        estimatedWastedSpend: optimizationPlan.estimatedWastedSpend,
        breakdowns: optimizationPlan.breakdowns,
        aiNarrative: optimizationPlan.aiNarrative,
        ai: optimizationPlan.aiUsage,
        googleRecommendations
      });
    } catch (error) {
      next(error);
    }
  }

  async generate(req, res, next) {
    try {
      const customerId = req.query.customerId;
      const resolvedCustomerId = customerId || googleAds.customerId;
      const campaignId = req.query.campaignId;
      const objectiveProfile = resolveObjectiveProfile(req.query.objective);
      const result = await insightsEngine.runAll(resolvedCustomerId, {
        startDate: req.query.start,
        endDate: req.query.end,
        configOverrides: {
          ...objectiveProfile.thresholds,
          ...(req.body || {})
        }
      });

      const filteredInsights = campaignId
        ? result.insights.filter((insight) => String(insight.campaign_id) === String(campaignId))
        : result.insights;
      const optimizationPlan = await recommendationsService.generatePlan({
        accountName: "Google Ads Account",
        context: campaignId ? filterContextByCampaign(result.context, campaignId) : result.context
      });

      res.json({
        range: result.range,
        objectiveProfile,
        insights: filteredInsights,
        recommendations: optimizationPlan
      });
    } catch (error) {
      next(error);
    }
  }

  async recommendationDetails(req, res, next) {
    try {
      const payload = await recommendationsService.getRecommendationDetails(req.params.insightId);
      res.json(payload);
    } catch (error) {
      next(error);
    }
  }

  async apply(req, res, next) {
    try {
      const result = await recommendationsService.applyAction({
        insightId: req.body.insightId,
        action: req.body.action,
        user: req.user
      });
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  async report(req, res, next) {
    try {
      const overviewReq = {
        query: {
          customerId: req.query.customerId,
          start: req.query.start,
          end: req.query.end,
          objective: req.query.objective
        },
        headers: req.headers
      };

      const overviewResult = await new Promise((resolve, reject) => {
        this.overview(
          overviewReq,
          { json: resolve },
          reject
        );
      });

      const campaignId =
        req.query.campaignId ||
        overviewResult.campaigns.sort((left, right) => toNumber(right.cost) - toNumber(left.cost))[0]?.campaign_id;

      const campaignResult = await new Promise((resolve, reject) => {
        this.campaignDetail(
          {
            params: { campaignId },
            query: {
              customerId: req.query.customerId,
              start: overviewResult.startDate,
              end: overviewResult.endDate,
              objective: req.query.objective
            },
            headers: req.headers
          },
          { json: resolve },
          reject
        );
      });

      const pdf = await reportService.buildClientPdf({
        overview: overviewResult,
        campaignDetail: campaignResult
      });

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", 'attachment; filename="insights-client-report.pdf"');
      res.send(pdf);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new InsightsController();
