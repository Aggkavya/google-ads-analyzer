const insightsModel = require("../models/insights.model");
const optimizationEngine = require("./optimization.engine");
const wasteDetectionEngine = require("./waste-detection.engine");
const deepseekService = require("./deepseek.service");
const { allowInsightApply, insightsConfig } = require("../config/env");
const memoryStore = require("../db/memory-store");
const { applyActionsTotal } = require("./monitoring.service");

function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(Number(value || 0) * factor) / factor;
}

class RecommendationsService {
  buildAiUsageMeta({ recommendations = [], aiNarrative = null }) {
    return {
      enabled: deepseekService.isEnabled(),
      recommendationSource: "rules_only",
      narrativeAvailable: Boolean(aiNarrative),
      verifiedCount: recommendations.length,
      systems: [
        "Deterministic rules generate campaign, keyword, search term, device, location, and time actions.",
        "Budget reallocation is calculated from campaign efficiency and target CPA, not guessed by AI.",
        "AI is used only to summarize already-validated actions into an executive narrative."
      ],
      summary: `${recommendations.length} actionable recommendations were generated from validated campaign data.`
    };
  }

  async generateAiNarrative({ accountName, targetCpa, optimizationPlan, range }) {
    if (!deepseekService.isEnabled()) {
      return null;
    }

    const topRecommendations = optimizationPlan.all.slice(0, 6).map((item) => ({
      type: item.type,
      campaign: item.campaign || item.source_campaign || "",
      action: item.action,
      reason: item.reason,
      impact_score: item.impact_score
    }));

    return deepseekService.generateNarrative({
      account_name: accountName,
      target_cpa: targetCpa,
      start_date: range.startDate,
      end_date: range.endDate,
      estimated_wasted_spend: optimizationPlan.estimatedWastedSpend.total,
      grouped_counts: {
        critical_actions: optimizationPlan.grouped.criticalActions.length,
        budget_optimization: optimizationPlan.grouped.budgetOptimization.length,
        keyword_optimization: optimizationPlan.grouped.keywordOptimization.length,
        targeting_optimization: optimizationPlan.grouped.targetingOptimization.length,
        scaling_opportunities: optimizationPlan.grouped.scalingOpportunities.length
      },
      top_recommendations: topRecommendations
    }).catch(() => null);
  }

  async generatePlan({ accountName, context }) {
    const optimizationPlan = optimizationEngine.run(context);
    const wasteDetections = wasteDetectionEngine.run(context);
    const aiNarrative = await this.generateAiNarrative({
      accountName,
      targetCpa: context.targetCpa || insightsConfig.target_cpa_default,
      optimizationPlan,
      range: {
        startDate: context.startDate,
        endDate: context.endDate
      }
    });

    return {
      ...optimizationPlan,
      wasteDetections,
      aiNarrative,
      aiUsage: this.buildAiUsageMeta({
        recommendations: optimizationPlan.all,
        aiNarrative
      })
    };
  }

  async getRecommendationDetails(insightId) {
    const insight = await insightsModel.getById(insightId);
    if (!insight) {
      return {
        insight: null,
        recommendations: [],
        estimatedImpact: null
      };
    }

    let snapshot = insight.metric_snapshot || {};
    if (typeof snapshot === "string") {
      try {
        snapshot = JSON.parse(snapshot);
      } catch (_error) {
        snapshot = {};
      }
    }

    return {
      insight,
      recommendations: [],
      estimatedImpact: {
        kind: insight.insight_type,
        summary: insight.reason,
        metricSnapshot: snapshot
      }
    };
  }

  async applyAction({ insightId, action, user }) {
    if (!user || user.role !== "admin") {
      const error = new Error("Admin role required to apply insights.");
      error.statusCode = 403;
      throw error;
    }

    if (!allowInsightApply) {
      const error = new Error("Insight apply is disabled. Enable ALLOW_INSIGHT_APPLY=true to permit mutate calls.");
      error.statusCode = 501;
      throw error;
    }

    applyActionsTotal.inc();
    const insight = await insightsModel.markApplied(insightId);
    memoryStore.auditLogs.push({
      id: memoryStore.auditLogs.length + 1,
      user_id: user.id,
      action: "apply_insight_action",
      payload: {
        insightId,
        action
      },
      created_at: new Date().toISOString()
    });

    return {
      applied: true,
      insight,
      action,
      message: "Application pipeline acknowledged. Wire concrete Google Ads mutate calls here per action type."
    };
  }
}

module.exports = new RecommendationsService();
