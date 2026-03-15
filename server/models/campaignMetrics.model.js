const memoryStore = require("../db/memory-store");
const { isDbEnabled, query } = require("../db/pool");

class CampaignMetricsModel {
  async upsertMany(rows) {
    if (!rows.length) {
      return [];
    }

    const writeToMemory = () => {
      rows.forEach((row) => {
        const index = memoryStore.campaignMetrics.findIndex(
          (entry) =>
            entry.customer_id === row.customer_id &&
            entry.campaign_id === row.campaign_id &&
            entry.date === row.date &&
            (entry.device || "") === (row.device || "") &&
            (entry.location_id || "") === (row.location_id || "")
        );

        if (index >= 0) {
          memoryStore.campaignMetrics[index] = { ...memoryStore.campaignMetrics[index], ...row };
        } else {
          memoryStore.campaignMetrics.push({ id: memoryStore.campaignMetrics.length + 1, ...row });
        }
      });

      return rows;
    };

    if (!isDbEnabled()) {
      return writeToMemory();
    }

    try {
      for (const row of rows) {
        await query(
          `
            INSERT INTO campaign_metrics (
              customer_id, campaign_id, campaign_name, channel_type, date, impressions, clicks,
              cost_micros, conversions, impression_share, quality_score, device, location_id
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
            ON CONFLICT (customer_id, campaign_id, date, device, location_id)
            DO UPDATE SET
              campaign_name = EXCLUDED.campaign_name,
              channel_type = EXCLUDED.channel_type,
              impressions = EXCLUDED.impressions,
              clicks = EXCLUDED.clicks,
              cost_micros = EXCLUDED.cost_micros,
              conversions = EXCLUDED.conversions,
              impression_share = EXCLUDED.impression_share,
              quality_score = EXCLUDED.quality_score
          `,
          [
            row.customer_id,
            row.campaign_id,
            row.campaign_name,
            row.channel_type,
            row.date,
            row.impressions,
            row.clicks,
            row.cost_micros,
            row.conversions,
            row.impression_share,
            row.quality_score,
            row.device || "",
            row.location_id || ""
          ]
        );
      }

      return rows;
    } catch (_error) {
      return writeToMemory();
    }
  }

  async getByCustomerRange(customerId, startDate, endDate) {
    const readFromMemory = () =>
      memoryStore.campaignMetrics.filter(
        (row) => row.customer_id === customerId && row.date >= startDate && row.date <= endDate
      );
    
    if (!isDbEnabled()) {
      return readFromMemory();
    }

    try {
      const result = await query(
        `
          SELECT *
          FROM campaign_metrics
          WHERE customer_id = $1 AND date BETWEEN $2 AND $3
          ORDER BY date DESC
        `,
        [customerId, startDate, endDate]
      );

      return result.rows;
    } catch (_error) {
      return readFromMemory();
    }
  }

  async getCampaignSeries(customerId, campaignId, startDate, endDate) {
    const rows = await this.getByCustomerRange(customerId, startDate, endDate);
    return rows.filter((row) => String(row.campaign_id) === String(campaignId));
  }
}

module.exports = new CampaignMetricsModel();
