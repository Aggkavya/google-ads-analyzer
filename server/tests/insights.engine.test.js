const test = require("node:test");
const assert = require("node:assert/strict");

const detectLowCtr = require("../services/insights/detectors/lowCtr.detector");
const detectWastedSpend = require("../services/insights/detectors/wastedSpend.detector");

test("low CTR detector flags low-CTR campaigns with enough impressions", () => {
  const findings = detectLowCtr(
    {
      customerId: 1,
      campaigns: [
        {
          campaign_id: 123,
          channel_type: "Search",
          ctr: 0.003,
          impressions: 10000,
          clicks: 30
        }
      ]
    },
    {
      ctr_threshold_search: 0.008,
      ctr_threshold_display: 0.002,
      min_impr_for_ctr_check: 1000
    }
  );

  assert.equal(findings.length, 1);
  assert.equal(findings[0].insight_type, "low_ctr");
  assert.equal(findings[0].campaign_id, 123);
});

test("wasted spend detector flags campaign spend without conversions", () => {
  const findings = detectWastedSpend(
    {
      customerId: 1,
      campaigns: [
        {
          campaign_id: 888,
          cost: 1500,
          conversions: 0,
          clicks: 90
        }
      ],
      keywords: []
    },
    {
      wasted_spend_min: 1000,
      high_spend_keyword_min: 500
    }
  );

  assert.equal(findings.length, 1);
  assert.equal(findings[0].insight_type, "wasted_spend");
  assert.equal(findings[0].severity, 5);
});
