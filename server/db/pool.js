const { Pool } = require("pg");
const { databaseUrl } = require("../config/env");

let pool = null;

if (databaseUrl) {
  pool = new Pool({
    connectionString: databaseUrl
  });
}

function isDbEnabled() {
  return Boolean(pool);
}

async function query(text, params = []) {
  if (!pool) {
    throw new Error("DATABASE_URL is not configured.");
  }

  return pool.query(text, params);
}

module.exports = {
  pool,
  query,
  isDbEnabled
};
