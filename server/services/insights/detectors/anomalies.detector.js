module.exports = function detectAudienceAndDeviceAnomalies(context, config) {
  const deviceAvg = context.deviceSegments.reduce((sum, item) => sum + item.conversion_rate, 0) /
    Math.max(context.deviceSegments.length, 1);
  const locationAvg = context.locationSegments.reduce((sum, item) => sum + item.conversion_rate, 0) /
    Math.max(context.locationSegments.length, 1);

  const findings = [];

  context.deviceSegments.forEach((device) => {
    if (device.conversion_rate < deviceAvg * config.device_anomaly_ratio && device.clicks > 20) {
      findings.push({
        customer_id: context.customerId,
        insight_type: "device_anomaly",
        severity: 3,
        metric_snapshot: device,
        reason: `${device.device} conversion rate ${device.conversion_rate.toFixed(4)} is below device baseline ${deviceAvg.toFixed(4)}.`,
        recommended_action: [
          { type: "adjust_device_bid_modifier", priority: 1 }
        ]
      });
    }
  });

  context.locationSegments.forEach((location) => {
    if (location.conversion_rate < locationAvg * config.location_anomaly_ratio && location.clicks > 10) {
      findings.push({
        customer_id: context.customerId,
        insight_type: "location_anomaly",
        severity: 3,
        metric_snapshot: location,
        reason: `Location ${location.location_id} conversion rate ${location.conversion_rate.toFixed(4)} is below baseline ${locationAvg.toFixed(4)}.`,
        recommended_action: [
          { type: "reduce_location_bid_modifier", priority: 1 }
        ]
      });
    }
  });

  return findings;
};
