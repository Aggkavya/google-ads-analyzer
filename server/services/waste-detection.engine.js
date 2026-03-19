function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(Number(value || 0) * factor) / factor;
}

function groupBy(rows, buildKey, seedFactory, reducer) {
  const map = new Map();

  rows.forEach((row) => {
    const key = buildKey(row);
    const current = map.get(key) || seedFactory(row);
    reducer(current, row);
    map.set(key, current);
  });

  return [...map.values()];
}

function aggregateKeywords(keywords) {
  return groupBy(
    keywords,
    (row) => `${row.campaign_id}:${row.keyword_id || row.keyword_text}`,
    (row) => ({
      campaign_id: row.campaign_id,
      campaign_name: row.campaign_name,
      keyword: row.keyword_text,
      spend: 0,
      clicks: 0,
      conversions: 0,
      quality_score_sum: 0,
      quality_score_count: 0
    }),
    (current, row) => {
      current.spend += Number(row.cost || row.cost_micros || 0) / (row.cost ? 1 : 1_000_000);
      current.clicks += Number(row.clicks || 0);
      current.conversions += Number(row.conversions || 0);
      if (row.quality_score) {
        current.quality_score_sum += Number(row.quality_score);
        current.quality_score_count += 1;
      }
    }
  ).map((row) => ({
    ...row,
    cpa: row.conversions ? row.spend / row.conversions : row.spend,
    quality_score: row.quality_score_count ? row.quality_score_sum / row.quality_score_count : null
  }));
}

function aggregateSearchTerms(searchTerms) {
  return groupBy(
    searchTerms,
    (row) => `${row.campaign_id}:${row.search_term}`,
    (row) => ({
      campaign_id: row.campaign_id,
      campaign_name: row.campaign_name,
      search_term: row.search_term,
      spend: 0,
      clicks: 0,
      conversions: 0
    }),
    (current, row) => {
      current.spend += Number(row.cost || 0);
      current.clicks += Number(row.clicks || 0);
      current.conversions += Number(row.conversions || 0);
    }
  ).map((row) => ({
    ...row,
    cpa: row.conversions ? row.spend / row.conversions : row.spend
  }));
}

function aggregateDevices(deviceSegments) {
  return groupBy(
    deviceSegments,
    (row) => `${row.campaign_id}:${row.device}`,
    (row) => ({
      campaign_id: row.campaign_id,
      campaign_name: row.campaign_name,
      device: row.device,
      spend: 0,
      clicks: 0,
      conversions: 0
    }),
    (current, row) => {
      current.spend += Number(row.cost || 0);
      current.clicks += Number(row.clicks || 0);
      current.conversions += Number(row.conversions || 0);
    }
  ).map((row) => ({
    ...row,
    cpa: row.conversions ? row.spend / row.conversions : row.spend
  }));
}

function aggregateLocations(locationSegments) {
  return groupBy(
    locationSegments,
    (row) => `${row.campaign_id}:${row.location_id || row.location}`,
    (row) => ({
      campaign_id: row.campaign_id,
      campaign_name: row.campaign_name,
      location: row.location || row.location_id,
      spend: 0,
      clicks: 0,
      conversions: 0
    }),
    (current, row) => {
      current.spend += Number(row.cost || 0);
      current.clicks += Number(row.clicks || 0);
      current.conversions += Number(row.conversions || 0);
    }
  ).map((row) => ({
    ...row,
    cpa: row.conversions ? row.spend / row.conversions : row.spend
  }));
}

function aggregateHours(hourlyPerformance) {
  return groupBy(
    hourlyPerformance,
    (row) => `${row.campaign_id}:${row.hour}`,
    (row) => ({
      campaign_id: row.campaign_id,
      campaign_name: row.campaign_name,
      hour_of_day: row.hour,
      spend: 0,
      clicks: 0,
      conversions: 0
    }),
    (current, row) => {
      current.spend += Number(row.cost || 0);
      current.clicks += Number(row.clicks || 0);
      current.conversions += Number(row.conversions || 0);
    }
  ).map((row) => ({
    ...row,
    cpa: row.conversions ? row.spend / row.conversions : row.spend
  }));
}

function buildCampaignMap(campaigns) {
  return new Map((campaigns || []).map((campaign) => [String(campaign.campaign_id), campaign]));
}

function computePriorityScore({ estimatedWastedSpend = 0, cpaGap = 0, conversionLoss = 0 }) {
  return round(Number(estimatedWastedSpend || 0) + Number(cpaGap || 0) + Number(conversionLoss || 0));
}

function createWasteResult(base, scoring, ruleId) {
  return {
    ...base,
    rule_id: ruleId,
    rule_validated: true,
    spend: round(base.spend),
    conversions: round(base.conversions, 2),
    estimated_wasted_spend: round(base.estimated_wasted_spend),
    priority_score: computePriorityScore(scoring)
  };
}

class WasteDetectionEngine {
  run(context) {
    const targetCpa = Number(context.targetCpa || context.config?.target_cpa_default || 0);
    const spendThreshold = Number(context.config?.high_spend_keyword_min || context.config?.wasted_spend_min || 500);
    const hourSpendThreshold = Math.max(spendThreshold * 0.75, 250);
    const campaignMap = buildCampaignMap(context.campaigns || []);

    const results = [];
    const keywords = aggregateKeywords(context.keywords || []);
    const searchTerms = aggregateSearchTerms(context.searchTerms || []);
    const devices = aggregateDevices(context.deviceSegments || []);
    const locations = aggregateLocations(context.locationSegments || []);
    const hours = aggregateHours(context.hourlyPerformance || []);

    keywords
      .filter((row) => row.spend > spendThreshold && row.conversions === 0)
      .forEach((row) => {
        results.push(
          createWasteResult(
            {
              type: "keyword_pause",
              entity_type: "keyword",
              campaign: row.campaign_name,
              campaign_id: row.campaign_id,
              keyword: row.keyword,
              spend: row.spend,
              conversions: row.conversions,
              estimated_wasted_spend: row.spend,
              recommended_action: "Pause keyword"
            },
            {
              estimatedWastedSpend: row.spend,
              cpaGap: targetCpa,
              conversionLoss: row.spend / Math.max(targetCpa, 1)
            },
            "RULE_1_HIGH_SPEND_NO_CONVERSION_KEYWORD"
          )
        );
      });

    searchTerms
      .filter((row) => row.spend > spendThreshold && row.conversions === 0)
      .forEach((row) => {
        results.push(
          createWasteResult(
            {
              type: "negative_keyword_addition",
              entity_type: "search_term",
              campaign: row.campaign_name,
              campaign_id: row.campaign_id,
              search_term: row.search_term,
              spend: row.spend,
              conversions: row.conversions,
              estimated_wasted_spend: row.spend,
              recommended_action: "Add as negative keyword"
            },
            {
              estimatedWastedSpend: row.spend,
              cpaGap: targetCpa,
              conversionLoss: row.spend / Math.max(targetCpa, 1)
            },
            "RULE_1_HIGH_SPEND_NO_CONVERSION_SEARCH_TERM"
          )
        );
      });

    (context.campaigns || [])
      .filter((campaign) => campaign.cost_per_conversion > targetCpa * 2)
      .forEach((campaign) => {
        const estimatedWaste = Math.max(Number(campaign.cost || 0) - Number(campaign.conversions || 0) * targetCpa, 0);
        results.push(
          createWasteResult(
            {
              type: "campaign_bid_reduction",
              entity_type: "campaign",
              campaign: campaign.campaign_name,
              campaign_id: campaign.campaign_id,
              spend: campaign.cost,
              conversions: campaign.conversions,
              estimated_wasted_spend: estimatedWaste,
              recommended_action: "Reduce bids"
            },
            {
              estimatedWastedSpend: estimatedWaste,
              cpaGap: Math.max(Number(campaign.cost_per_conversion || 0) - targetCpa, 0) * Math.max(Number(campaign.conversions || 0), 1),
              conversionLoss: Math.max(Number(campaign.cost || 0) / Math.max(targetCpa, 1) - Number(campaign.conversions || 0), 0) * targetCpa
            },
            "RULE_2_HIGH_CPA_CAMPAIGN"
          )
        );
      });

    devices.forEach((row) => {
      const campaign = campaignMap.get(String(row.campaign_id));
      if (!campaign || !campaign.cost_per_conversion || row.cpa <= campaign.cost_per_conversion * 1.5) {
        return;
      }

      const estimatedWaste = Math.max(row.spend - row.conversions * campaign.cost_per_conversion, 0);
      results.push(
        createWasteResult(
          {
            type: "device_bid_reduction",
            entity_type: "device",
            campaign: row.campaign_name,
            campaign_id: row.campaign_id,
            device: row.device,
            spend: row.spend,
            conversions: row.conversions,
            estimated_wasted_spend: estimatedWaste,
            recommended_action: `Reduce bids on ${row.device}`
          },
          {
            estimatedWastedSpend: estimatedWaste,
            cpaGap: Math.max(row.cpa - campaign.cost_per_conversion, 0) * Math.max(row.conversions, 1),
            conversionLoss: row.spend / Math.max(targetCpa, 1)
          },
          "RULE_3_DEVICE_WASTE"
        )
      );
    });

    locations.forEach((row) => {
      const campaign = campaignMap.get(String(row.campaign_id));
      if (!campaign || !campaign.cost_per_conversion || row.cpa <= campaign.cost_per_conversion * 2) {
        return;
      }

      const estimatedWaste = Math.max(row.spend - row.conversions * campaign.cost_per_conversion, 0);
      results.push(
        createWasteResult(
          {
            type: "location_bid_reduction",
            entity_type: "location",
            campaign: row.campaign_name,
            campaign_id: row.campaign_id,
            location: row.location,
            spend: row.spend,
            conversions: row.conversions,
            estimated_wasted_spend: estimatedWaste,
            recommended_action: `Reduce bids or exclude ${row.location}`
          },
          {
            estimatedWastedSpend: estimatedWaste,
            cpaGap: Math.max(row.cpa - campaign.cost_per_conversion, 0) * Math.max(row.conversions, 1),
            conversionLoss: row.spend / Math.max(targetCpa, 1)
          },
          "RULE_4_LOCATION_WASTE"
        )
      );
    });

    hours
      .filter((row) => row.spend > hourSpendThreshold && row.conversions === 0)
      .forEach((row) => {
        results.push(
          createWasteResult(
            {
              type: "time_window_pause",
              entity_type: "time",
              campaign: row.campaign_name,
              campaign_id: row.campaign_id,
              hour_of_day: row.hour_of_day,
              spend: row.spend,
              conversions: row.conversions,
              estimated_wasted_spend: row.spend,
              recommended_action: `Pause ads during ${String(row.hour_of_day).padStart(2, "0")}:00-${String(row.hour_of_day).padStart(2, "0")}:59`
            },
            {
              estimatedWastedSpend: row.spend,
              cpaGap: targetCpa,
              conversionLoss: row.spend / Math.max(targetCpa, 1)
            },
            "RULE_5_TIME_OF_DAY_WASTE"
          )
        );
      });

    return results.sort((left, right) => {
      if (right.estimated_wasted_spend !== left.estimated_wasted_spend) {
        return right.estimated_wasted_spend - left.estimated_wasted_spend;
      }

      return right.priority_score - left.priority_score;
    });
  }
}

module.exports = new WasteDetectionEngine();
