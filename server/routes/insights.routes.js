const express = require("express");
const insightsController = require("../controllers/insights.controller");

const router = express.Router();

router.get("/overview", insightsController.overview.bind(insightsController));
router.get("/campaign/:campaignId", insightsController.campaignDetail.bind(insightsController));
router.post("/generate", insightsController.generate.bind(insightsController));
router.get("/recommendations/:insightId", insightsController.recommendationDetails.bind(insightsController));
router.post("/apply", insightsController.apply.bind(insightsController));
router.get("/report", insightsController.report.bind(insightsController));

module.exports = router;
