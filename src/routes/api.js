const express = require("express");
const dashboardService = require("../services/dashboardService");
const recommendationService = require("../services/recommendationService");
const exportService = require("../services/exportService");
const insightService = require("../services/insightService");
const reportService = require("../services/reportService");

const router = express.Router();

router.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "google-ads-dashboard",
    checkedAt: new Date().toISOString()
  });
});

router.get("/dashboard", async (_req, res, next) => {
  try {
    const data = await dashboardService.getDashboardSnapshot();
    res.json(data);
  } catch (error) {
    next(error);
  }
});

router.get("/recommendations", async (_req, res, next) => {
  try {
    const [recommendations, alerts, aiContext] = await Promise.all([
      recommendationService.getRecommendations(),
      recommendationService.getAlerts(),
      recommendationService.buildAiContext()
    ]);

    res.json({ recommendations, alerts, aiContext });
  } catch (error) {
    next(error);
  }
});

router.get("/insights", async (_req, res, next) => {
  try {
    const insights = await insightService.getInsights();
    res.json(insights);
  } catch (error) {
    next(error);
  }
});

router.get("/exports/campaigns.csv", async (_req, res, next) => {
  try {
    const csv = await exportService.getCampaignCsv();
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="campaigns.csv"');
    res.send(csv);
  } catch (error) {
    next(error);
  }
});

router.get("/exports/dashboard.json", async (_req, res, next) => {
  try {
    const payload = await exportService.getDashboardJson();
    res.setHeader("Content-Disposition", 'attachment; filename="dashboard.json"');
    res.json(payload);
  } catch (error) {
    next(error);
  }
});

router.get("/reports/client.pdf", async (_req, res, next) => {
  try {
    const pdf = await reportService.buildClientReportBuffer();
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'attachment; filename="client-performance-report.pdf"');
    res.send(pdf);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
