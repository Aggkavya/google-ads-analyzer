const memoryStore = require("../db/memory-store");
const { isDbEnabled, query } = require("../db/pool");

class AdMetricsModel {
  async upsertMany(rows) {
    if (!rows.length) {
      return [];
    }

    const writeToMemory = () => {
      rows.forEach((row) => {
        const index = memoryStore.adMetrics.findIndex(
          (entry) =>
            entry.customer_id === row.customer_id &&
            entry.ad_id === row.ad_id &&
            entry.date === row.date &&
            (entry.device || "") === (row.device || "") &&
            (entry.location_id || "") === (row.location_id || "")
        );
        if (index >= 0) {
          memoryStore.adMetrics[index] = { ...memoryStore.adMetrics[index], ...row };
        } else {
          memoryStore.adMetrics.push({ id: memoryStore.adMetrics.length + 1, ...row });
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
            INSERT INTO ad_metrics (
              customer_id, campaign_id, ad_group_id, ad_id, ad_name, ad_type, date, impressions,
              clicks, cost_micros, conversions, impression_share, quality_score, device, location_id
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
            ON CONFLICT (customer_id, ad_id, date, device, location_id)
            DO UPDATE SET
              campaign_id = EXCLUDED.campaign_id,
              ad_group_id = EXCLUDED.ad_group_id,
              ad_name = EXCLUDED.ad_name,
              ad_type = EXCLUDED.ad_type,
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
            row.ad_group_id,
            row.ad_id,
            row.ad_name,
            row.ad_type,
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
      memoryStore.adMetrics.filter(
        (row) => row.customer_id === customerId && row.date >= startDate && row.date <= endDate
      );

    if (!isDbEnabled()) {
      return readFromMemory();
    }

    try {
      const result = await query(
        `
          SELECT *
          FROM ad_metrics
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
}

module.exports = new AdMetricsModel();
