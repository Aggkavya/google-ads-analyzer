const memoryStore = require("../db/memory-store");
const { isDbEnabled, query } = require("../db/pool");

class RecommendationsModel {
  async createMany(rows) {
    if (!rows.length) {
      return [];
    }

    const writeToMemory = () =>
      rows.map((row) => {
        const stored = {
          id: memoryStore.recommendations.length + 1,
          created_at: new Date().toISOString(),
          ...row
        };
        memoryStore.recommendations.push(stored);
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
            INSERT INTO recommendations (insight_id, engine, text, actions, score)
            VALUES ($1,$2,$3,$4,$5)
            RETURNING *
          `,
          [row.insight_id, row.engine, row.text, JSON.stringify(row.actions || []), row.score || null]
        );
        created.push(result.rows[0]);
      }
      return created;
    } catch (_error) {
      return writeToMemory();
    }
  }

  async listByInsightId(insightId) {
    const readFromMemory = () =>
      memoryStore.recommendations.filter((row) => String(row.insight_id) === String(insightId));

    if (!isDbEnabled()) {
      return readFromMemory();
    }

    try {
      const result = await query(
        `SELECT * FROM recommendations WHERE insight_id = $1 ORDER BY created_at DESC`,
        [insightId]
      );

      return result.rows;
    } catch (_error) {
      return readFromMemory();
    }
  }
}

module.exports = new RecommendationsModel();
