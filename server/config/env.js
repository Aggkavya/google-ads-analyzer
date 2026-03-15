const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

function getEnv(name, fallback = "") {
  return process.env[name] || fallback;
}

function loadInsightsConfig() {
  const configPath = path.resolve(
    process.cwd(),
    getEnv("INSIGHTS_CONFIG_PATH", "server/config/insights.config.json")
  );

  const file = fs.readFileSync(configPath, "utf8");
  return JSON.parse(file);
}

module.exports = {
  nodeEnv: getEnv("NODE_ENV", "development"),
  port: Number(getEnv("PORT", 3000)),
  insightsEnabled: getEnv("INSIGHTS_ENABLED", "true") === "true",
  deepseekEnabled: getEnv("DEEPSEEK_ENABLED", "true") === "true",
  allowInsightApply: getEnv("ALLOW_INSIGHT_APPLY", "false") === "true",
  databaseUrl: getEnv("DATABASE_URL"),
  appBaseUrl: getEnv("APP_BASE_URL", `http://localhost:${getEnv("PORT", 3000)}`),
  googleAds: {
    developerToken: getEnv("GOOGLE_ADS_DEVELOPER_TOKEN"),
    clientId: getEnv("GOOGLE_ADS_CLIENT_ID"),
    clientSecret: getEnv("GOOGLE_ADS_CLIENT_SECRET"),
    refreshToken: getEnv("GOOGLE_ADS_REFRESH_TOKEN"),
    loginCustomerId: getEnv("GOOGLE_ADS_LOGIN_CUSTOMER_ID"),
    customerId: getEnv("GOOGLE_ADS_CUSTOMER_ID")
  },
  deepseek: {
    apiKey: getEnv("DEEPSEEK_API_KEY", getEnv("AI_API_KEY")),
    baseUrl: getEnv("DEEPSEEK_BASE_URL", getEnv("AI_BASE_URL", "https://api.deepseek.com")),
    model: getEnv("DEEPSEEK_MODEL", getEnv("AI_MODEL", "deepseek-chat"))
  },
  insightsConfig: loadInsightsConfig()
};
