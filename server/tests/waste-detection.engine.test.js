const test = require("node:test");
const assert = require("node:assert/strict");

const wasteDetectionEngine = require("../services/waste-detection.engine");

test("waste detection engine returns actionable waste items sorted by estimated waste", () => {
  const results = wasteDetectionEngine.run({
    targetCpa: 60,
    config: {
      high_spend_keyword_min: 500,
      wasted_spend_min: 1000
    },
    campaigns: [
      {
        campaign_id: 1,
        campaign_name: "Generic CRM",
        cost: 9000,
        conversions: 20,
        cost_per_conversion: 450
      }
    ],
    keywords: [
      {
        campaign_id: 1,
        campaign_name: "Generic CRM",
        keyword_text: "free crm software",
        cost: 3200,
        clicks: 90,
        conversions: 0,
        quality_score: 3
      }
    ],
    searchTerms: [
      {
        campaign_id: 1,
        campaign_name: "Generic CRM",
        search_term: "crm templates free",
        cost: 1800,
        clicks: 44,
        conversions: 0
      }
    ],
    deviceSegments: [
      {
        campaign_id: 1,
        campaign_name: "Generic CRM",
        device: "Mobile",
        cost: 2400,
        clicks: 80,
        conversions: 2
      }
    ],
    locationSegments: [
      {
        campaign_id: 1,
        campaign_name: "Generic CRM",
        location: "Delhi",
        cost: 1500,
        clicks: 33,
        conversions: 1
      }
    ],
    hourlyPerformance: [
      {
        campaign_id: 1,
        campaign_name: "Generic CRM",
        hour: 2,
        cost: 900,
        clicks: 22,
        conversions: 0
      }
    ]
  });

  assert.equal(results[0].entity_type, "campaign");
  assert.equal(results[0].recommended_action, "Reduce bids");
  assert.equal(results[1].entity_type, "keyword");
  assert.equal(results[1].keyword, "free crm software");

  const byType = Object.fromEntries(results.map((item) => [item.entity_type, item]));
  assert.equal(byType.search_term.recommended_action, "Add as negative keyword");
  assert.match(byType.device.recommended_action, /Reduce bids on Mobile/);
  assert.match(byType.location.recommended_action, /Reduce bids or exclude Delhi/);
  assert.match(byType.time.recommended_action, /Pause ads during 02:00-02:59/);

  for (let index = 1; index < results.length; index += 1) {
    assert.ok(results[index - 1].estimated_wasted_spend >= results[index].estimated_wasted_spend);
  }
});
