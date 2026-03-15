const client = require("prom-client");

const register = new client.Registry();
client.collectDefaultMetrics({ register });

const insightRunsTotal = new client.Counter({
  name: "insight_runs_total",
  help: "Total detector engine runs"
});

const deepseekCallsTotal = new client.Counter({
  name: "deepseek_calls_total",
  help: "Total DeepSeek calls"
});

const applyActionsTotal = new client.Counter({
  name: "apply_actions_total",
  help: "Total applied insight actions"
});

register.registerMetric(insightRunsTotal);
register.registerMetric(deepseekCallsTotal);
register.registerMetric(applyActionsTotal);

module.exports = {
  register,
  insightRunsTotal,
  deepseekCallsTotal,
  applyActionsTotal
};
