const gaService = require("../ga.service");
const campaignMetricsModel = require("../../models/campaignMetrics.model");
const adMetricsModel = require("../../models/adMetrics.model");
const keywordMetricsModel = require("../../models/keywordMetrics.model");
const memoryStore = require("../../db/memory-store");

function toIsoDate(date) {
  return new Date(date).toISOString().slice(0, 10);
}

function buildRange(daysBackStart, daysBackEnd = daysBackStart) {
  const end = new Date();
  end.setDate(end.getDate() - daysBackEnd);
  const start = new Date();
  start.setDate(start.getDate() - daysBackStart);
  return {
    startDate: toIsoDate(start),
    endDate: toIsoDate(end)
  };
}

class MetricsIngestService {
  async runIngest({ customerId, startDate, endDate, cadence = "manual" }) {
    gaService.resetOperationCount();
    const run = {
      id: memoryStore.etlRuns.length + 1,
      run_type: cadence,
      customer_id: Number(customerId),
      started_at: new Date().toISOString(),
      status: "running",
      api_operations: 0,
      log: {}
    };
    memoryStore.etlRuns.push(run);

    try {
      const [campaignMetrics, adMetrics, keywordMetrics] = await Promise.all([
        gaService.fetchCampaignMetrics({ customerId, startDate, endDate }),
        gaService.fetchAdMetrics({ customerId, startDate, endDate }),
        gaService.fetchKeywordMetrics({ customerId, startDate, endDate })
      ]);

      await Promise.all([
        campaignMetricsModel.upsertMany(campaignMetrics),
        adMetricsModel.upsertMany(adMetrics),
        keywordMetricsModel.upsertMany(keywordMetrics)
      ]);

      run.status = "completed";
      run.finished_at = new Date().toISOString();
      run.api_operations = gaService.getOperationCount();
      run.log = {
        campaign_rows: campaignMetrics.length,
        ad_rows: adMetrics.length,
        keyword_rows: keywordMetrics.length
      };

      return {
        ...run,
        range: { startDate, endDate }
      };
    } catch (error) {
      run.status = "failed";
      run.finished_at = new Date().toISOString();
      run.api_operations = gaService.getOperationCount();
      run.log = {
        error: error.message
      };
      throw error;
    }
  }

  async runDailySnapshot(customerId) {
    const { startDate, endDate } = buildRange(1);
    return this.runIngest({ customerId, startDate, endDate, cadence: "daily" });
  }

  async runHourlyIncremental(customerId) {
    const endDate = toIsoDate(new Date());
    const startDate = toIsoDate(new Date(Date.now() - 3 * 60 * 60 * 1000));
    return this.runIngest({ customerId, startDate, endDate, cadence: "hourly" });
  }
}

module.exports = new MetricsIngestService();
