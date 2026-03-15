const memoryStore = require("../db/memory-store");
const { isDbEnabled, query } = require("../db/pool");

class InsightsModel {
  async createMany(rows) {
    if (!rows.length) {
      return [];
    }

    const writeToMemory = () =>
      rows.map((row) => {
        const stored = {
          id: memoryStore.insights.length + 1,
          detected_at: new Date().toISOString(),
          applied: false,
          ignored: false,
          ...row
        };
        memoryStore.insights.push(stored);
        return stored;
      });

    if (!isDbEnabled()) {
      return writeToMemory();
    }

    try {
      const created = [];
      for (const row of rows) {
        const result = await query(
          `
            INSERT INTO insights (
              customer_id, campaign_id, ad_id, keyword_id, insight_type, severity,
              metric_snapshot, reason, recommended_action
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
            RETURNING *
          `,
          [
            row.customer_id,
            row.campaign_id || null,
            row.ad_id || null,
            row.keyword_id || null,
            row.insight_type,
            row.severity,
            JSON.stringify(row.metric_snapshot || {}),
            row.reason,
            JSON.stringify(row.recommended_action || [])
          ]
        );
        created.push(result.rows[0]);
      }
      return created;
    } catch (_error) {
      return writeToMemory();
    }
  }

  async listRecent(customerId, limit = 25) {
    const readFromMemory = () =>
      memoryStore.insights
        .filter((row) => String(row.customer_id) === String(customerId))
        .slice(-limit)
        .reverse();

    if (!isDbEnabled()) {
      return readFromMemory();
    }

    try {
      const result = await query(
        `
          SELECT *
          FROM insights
          WHERE customer_id = $1
          ORDER BY detected_at DESC
          LIMIT $2
        `,
        [customerId, limit]
      );

      return result.rows;
    } catch (_error) {
      return readFromMemory();
    }
  }

  async listByCampaign(customerId, campaignId) {
    const readFromMemory = () =>
      memoryStore.insights.filter(
        (row) =>
          String(row.customer_id) === String(customerId) &&
          String(row.campaign_id) === String(campaignId)
      );

    if (!isDbEnabled()) {
      return readFromMemory();
    }

    try {
      const result = await query(
        `
          SELECT *
          FROM insights
          WHERE customer_id = $1 AND campaign_id = $2
          ORDER BY detected_at DESC
        `,
        [customerId, campaignId]
      );

      return result.rows;
    } catch (_error) {
      return readFromMemory();
    }
  }

  async getById(id) {
    const readFromMemory = () => memoryStore.insights.find((row) => String(row.id) === String(id)) || null;
    if (!isDbEnabled()) {
      return readFromMemory();
    }

    try {
      const result = await query(`SELECT * FROM insights WHERE id = $1`, [id]);
      return result.rows[0] || null;
    } catch (_error) {
      return readFromMemory();
    }
  }

  async markApplied(id) {
    const writeToMemory = () => {
      const found = memoryStore.insights.find((row) => String(row.id) === String(id));
      if (found) {
        found.applied = true;
      }
      return found || null;
    };

    if (!isDbEnabled()) {
      return writeToMemory();
    }

    try {
      const result = await query(
        `UPDATE insights SET applied = TRUE WHERE id = $1 RETURNING *`,
        [id]
      );
      return result.rows[0] || null;
    } catch (_error) {
      return writeToMemory();
    }
  }
}

module.exports = new InsightsModel();
