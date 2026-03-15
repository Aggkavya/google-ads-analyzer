module.exports = function detectAdScheduling(context) {
  const avgRate = context.hourlyPerformance.reduce((sum, row) => sum + row.conversion_rate, 0) /
    Math.max(context.hourlyPerformance.length, 1);

  return context.hourlyPerformance
    .filter((row) => row.conversion_rate > avgRate && row.clicks > 5)
    .slice(0, 4)
    .map((row) => ({
      customer_id: context.customerId,
      insight_type: "ad_schedule_opportunity",
      severity: 2,
      metric_snapshot: row,
      reason: `Hour ${row.hour}:00 converts at ${row.conversion_rate.toFixed(4)} vs average ${avgRate.toFixed(4)}.`,
      recommended_action: [
        { type: "increase_bid_during_hour", hour: row.hour, priority: 1 }
      ]
    }));
};
