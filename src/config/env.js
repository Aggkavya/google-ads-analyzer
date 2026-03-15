const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

function getEnv(name, fallback = "") {
  return process.env[name] || fallback;
}

module.exports = {
  env: getEnv("NODE_ENV", "development"),
  port: Number(getEnv("PORT", 3000)),
  googleAds: {
    developerToken: getEnv("GOOGLE_ADS_DEVELOPER_TOKEN"),
    clientId: getEnv("GOOGLE_ADS_CLIENT_ID"),
    clientSecret: getEnv("GOOGLE_ADS_CLIENT_SECRET"),
    refreshToken: getEnv("GOOGLE_ADS_REFRESH_TOKEN"),
    loginCustomerId: getEnv("GOOGLE_ADS_LOGIN_CUSTOMER_ID"),
    customerId: getEnv("GOOGLE_ADS_CUSTOMER_ID")
  },
  ai: {
    provider: getEnv("AI_PROVIDER", "deepseek"),
    apiKey: getEnv("AI_API_KEY"),
    baseUrl: getEnv("AI_BASE_URL", "https://api.deepseek.com"),
    model: getEnv("AI_MODEL", "deepseek-chat")
  },
  databaseUrl: getEnv("DATABASE_URL")
};
