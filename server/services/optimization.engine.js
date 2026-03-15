function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(Number(value || 0) * factor) / factor;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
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

function campaignDailySpend(campaign, rangeDays) {
  return Number(campaign?.cost || 0) / Math.max(Number(rangeDays || 1), 1);
}

function computeImpactScore({ spendWaste = 0, cpaGap = 0, conversionLoss = 0 }) {
  return round(Number(spendWaste || 0) + Number(cpaGap || 0) + Number(conversionLoss || 0));
}

function computePriority(impactScore) {
  if (impactScore >= 10000) {
    return "Critical";
  }

  if (impactScore >= 4000) {
    return "High";
  }

  if (impactScore >= 1500) {
    return "Medium";
  }

  return "Low";
}

function createRecommendation(group, recommendation, scoreParts) {
  const impactScore = computeImpactScore(scoreParts);

  return {
    ...recommendation,
    group,
    impact_score: impactScore,
    priority: computePriority(impactScore)
  };
}

function aggregateKeywords(keywords) {
  return groupBy(
    keywords,
    (row) => `${row.campaign_id}:${row.keyword_id || row.keyword_text}`,
    (row) => ({
      campaign_id: row.campaign_id,
      campaign_name: row.campaign_name,
      keyword_id: row.keyword_id,
      keyword: row.keyword_text,
      clicks: 0,
      cost: 0,
      conversions: 0,
      quality_score_sum: 0,
      quality_score_count: 0
    }),
    (current, row) => {
      current.clicks += Number(row.clicks || 0);
      current.cost += Number(row.cost || row.cost_micros || 0) / (row.cost ? 1 : 1_000_000);
      current.conversions += Number(row.conversions || 0);
      if (row.quality_score) {
        current.quality_score_sum += Number(row.quality_score);
        current.quality_score_count += 1;
      }
    }
  ).map((row) => ({
    ...row,
    cpa: row.conversions ? row.cost / row.conversions : row.cost,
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
      clicks: 0,
      spend: 0,
      conversions: 0
    }),
    (current, row) => {
      current.clicks += Number(row.clicks || 0);
      current.spend += Number(row.cost || 0);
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
    (row) => `${row.campaign_id}:${row.location_id}`,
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

function computeEstimatedWastedSpend({ campaigns, keywords, searchTerms }) {
  const byCampaign = new Map();
  const searchWaste = groupBy(
    searchTerms.filter((row) => Number(row.conversions || 0) === 0),
    (row) => row.campaign_id,
    (row) => ({
      campaign_id: row.campaign_id,
      campaign_name: row.campaign_name,
      value: 0,
      source: "search_terms"
    }),
    (current, row) => {
      current.value += Number(row.spend || 0);
    }
  );

  searchWaste.forEach((row) => byCampaign.set(row.campaign_id, row));

  const keywordWaste = groupBy(
    keywords.filter((row) => Number(row.conversions || 0) === 0),
    (row) => row.campaign_id,
    (row) => ({
      campaign_id: row.campaign_id,
      campaign_name: row.campaign_name,
      value: 0,
      source: "keywords"
    }),
    (current, row) => {
      current.value += Number(row.cost || 0);
    }
  );

  keywordWaste.forEach((row) => {
    if (!byCampaign.has(row.campaign_id)) {
      byCampaign.set(row.campaign_id, row);
    }
  });

  campaigns
    .filter((campaign) => Number(campaign.conversions || 0) === 0)
    .forEach((campaign) => {
      if (!byCampaign.has(campaign.campaign_id)) {
        byCampaign.set(campaign.campaign_id, {
          campaign_id: campaign.campaign_id,
          campaign_name: campaign.campaign_name,
          value: Number(campaign.cost || 0),
          source: "campaign"
        });
      }
    });

  const rows = [...byCampaign.values()].map((row) => ({
    ...row,
    value: round(row.value)
  }));

  return {
    total: round(rows.reduce((sum, row) => sum + row.value, 0)),
    byCampaign: rows.sort((left, right) => right.value - left.value)
  };
}

class OptimizationEngine {
  run(context) {
    const targetCpa = Number(context.targetCpa || context.config?.target_cpa_default || 0);
    const minSpend = Number(context.config?.wasted_spend_min || 1000);
    const keywordWasteThreshold = Number(context.config?.high_spend_keyword_min || 500);
    const hourWasteThreshold = Math.max(keywordWasteThreshold * 0.75, 250);

    const keywords = aggregateKeywords(context.keywords || []);
    const searchTerms = aggregateSearchTerms(context.searchTerms || []);
    const devices = aggregateDevices(context.deviceSegments || []);
    const locations = aggregateLocations(context.locationSegments || []);
    const hours = aggregateHours(context.hourlyPerformance || []);
    const campaigns = context.campaigns || [];

    const grouped = {
      criticalActions: [],
      budgetOptimization: [],
      keywordOptimization: [],
      targetingOptimization: [],
      scalingOpportunities: []
    };

    campaigns.forEach((campaign) => {
      if (campaign.cost_per_conversion > targetCpa * 2 && campaign.cost > minSpend) {
        const ratio = campaign.cost_per_conversion / Math.max(targetCpa, 1);
        const bidCut = clamp(Math.round((ratio - 1) * 15), 20, 40);
        const reviewKeywords = keywords
          .filter((item) => item.campaign_id === campaign.campaign_id)
          .filter((item) => item.conversions === 0 || item.cpa > targetCpa)
          .sort((left, right) => right.cost - left.cost)
          .slice(0, 3)
          .map((item) => ({
            keyword: item.keyword,
            spend: round(item.cost),
            conversions: item.conversions,
            cpa: round(item.cpa)
          }));

        grouped.criticalActions.push(
          createRecommendation(
            "Critical actions",
            {
              type: "campaign_bid_reduction",
              campaign: campaign.campaign_name,
              campaign_id: campaign.campaign_id,
              spend: round(campaign.cost),
              current_cpa: round(campaign.cost_per_conversion),
              target_cpa: round(targetCpa),
              recommended_bid_change: `-${bidCut}%`,
              review_keywords: reviewKeywords,
              action: `Reduce bids by ${bidCut}% and review the highlighted keywords`,
              reason: `${campaign.campaign_name} is spending at CPA ${round(campaign.cost_per_conversion)}, which is ${round(ratio, 2)}x the target CPA ${round(targetCpa)}.`
            },
            {
              spendWaste: Math.max(campaign.cost - campaign.conversions * targetCpa, 0),
              cpaGap: Math.max(campaign.cost_per_conversion - targetCpa, 0) * Math.max(campaign.conversions, 1),
              conversionLoss: Math.max(campaign.cost / Math.max(targetCpa, 1) - campaign.conversions, 0) * targetCpa
            }
          )
        );
      }

      if (campaign.cost_per_conversion > 0 && campaign.cost_per_conversion < targetCpa && campaign.conversions > 20) {
        const increasePct = clamp(Math.round((1 - campaign.cost_per_conversion / Math.max(targetCpa, 1)) * 40), 15, 30);
        const dailyShift = round(campaignDailySpend(campaign, context.rangeDays) * (increasePct / 100));

        grouped.scalingOpportunities.push(
          createRecommendation(
            "Scaling opportunities",
            {
              type: "campaign_scale",
              campaign: campaign.campaign_name,
              campaign_id: campaign.campaign_id,
              current_cpa: round(campaign.cost_per_conversion),
              target_cpa: round(targetCpa),
              conversions: round(campaign.conversions),
              recommended_budget_increase: `₹${dailyShift}/day (+${increasePct}%)`,
              action: `Increase budget by ${increasePct}%`,
              reason: `${campaign.campaign_name} is converting below target CPA with ${round(campaign.conversions)} conversions, so it is a scale candidate.`
            },
            {
              spendWaste: 0,
              cpaGap: Math.max(targetCpa - campaign.cost_per_conversion, 0) * Math.max(campaign.conversions, 1),
              conversionLoss: Math.max(campaign.impression_share ? (1 - campaign.impression_share) * campaign.conversions : 0, 0) * targetCpa
            }
          )
        );
      }
    });

    keywords
      .filter((keyword) => keyword.cost > keywordWasteThreshold && keyword.conversions === 0)
      .forEach((keyword) => {
        grouped.keywordOptimization.push(
          createRecommendation(
            "Keyword optimization",
            {
              type: "keyword_pause",
              campaign: keyword.campaign_name,
              campaign_id: keyword.campaign_id,
              keyword: keyword.keyword,
              spend: round(keyword.cost),
              conversions: 0,
              quality_score: keyword.quality_score ? round(keyword.quality_score, 1) : null,
              action: "pause keyword",
              reason: `${keyword.keyword} spent ₹${round(keyword.cost)} with 0 conversions in the selected date range.`
            },
            {
              spendWaste: keyword.cost,
              cpaGap: targetCpa,
              conversionLoss: keyword.cost / Math.max(targetCpa, 1)
            }
          )
        );
      });

    searchTerms
      .filter((term) => term.spend > keywordWasteThreshold && term.conversions === 0)
      .forEach((term) => {
        grouped.keywordOptimization.push(
          createRecommendation(
            "Keyword optimization",
            {
              type: "negative_keyword_addition",
              campaign: term.campaign_name,
              campaign_id: term.campaign_id,
              search_term: term.search_term,
              spend: round(term.spend),
              conversions: 0,
              action: "add as negative keyword",
              reason: `${term.search_term} has spent ₹${round(term.spend)} with 0 conversions.`
            },
            {
              spendWaste: term.spend,
              cpaGap: targetCpa,
              conversionLoss: term.spend / Math.max(targetCpa, 1)
            }
          )
        );
      });

    devices.forEach((device) => {
      const campaign = campaigns.find((item) => item.campaign_id === device.campaign_id);
      if (!campaign || !campaign.cost_per_conversion || device.spend <= keywordWasteThreshold / 2) {
        return;
      }

      if (device.cpa > campaign.cost_per_conversion * 1.4) {
        const cut = clamp(Math.round((device.cpa / campaign.cost_per_conversion - 1) * 25), 15, 35);
        grouped.targetingOptimization.push(
          createRecommendation(
            "Targeting optimization",
            {
              type: "device_bid_adjustment",
              campaign: campaign.campaign_name,
              campaign_id: campaign.campaign_id,
              device: device.device,
              device_cpa: round(device.cpa),
              campaign_cpa: round(campaign.cost_per_conversion),
              spend: round(device.spend),
              recommended_bid_adjustment: `-${cut}% on ${device.device}`,
              action: `Reduce ${device.device} bid adjustment by ${cut}%`,
              reason: `${device.device} CPA is ${round(device.cpa)}, which is more than 40% above the campaign average CPA ${round(campaign.cost_per_conversion)}.`
            },
            {
              spendWaste: Math.max(device.spend - device.conversions * campaign.cost_per_conversion, 0),
              cpaGap: Math.max(device.cpa - campaign.cost_per_conversion, 0) * Math.max(device.conversions, 1),
              conversionLoss: device.spend / Math.max(targetCpa, 1)
            }
          )
        );
      }
    });

    hours
      .filter((hour) => hour.spend > hourWasteThreshold && hour.conversions === 0)
      .forEach((hour) => {
        grouped.targetingOptimization.push(
          createRecommendation(
            "Targeting optimization",
            {
              type: "ad_schedule_pause",
              campaign: hour.campaign_name,
              campaign_id: hour.campaign_id,
              hour_of_day: hour.hour_of_day,
              spend: round(hour.spend),
              conversions: 0,
              action: `Pause ads or apply a strong negative modifier for ${String(hour.hour_of_day).padStart(2, "0")}:00-${String(hour.hour_of_day).padStart(2, "0")}:59`,
              reason: `This hour consumed ₹${round(hour.spend)} with 0 conversions.`
            },
            {
              spendWaste: hour.spend,
              cpaGap: targetCpa,
              conversionLoss: hour.spend / Math.max(targetCpa, 1)
            }
          )
        );
      });

    locations.forEach((location) => {
      const campaign = campaigns.find((item) => item.campaign_id === location.campaign_id);
      if (!campaign || !campaign.cost_per_conversion || location.spend <= keywordWasteThreshold / 2) {
        return;
      }

      if (location.cpa > campaign.cost_per_conversion * 2) {
        const cut = clamp(Math.round((location.cpa / campaign.cost_per_conversion - 1) * 20), 20, 35);
        grouped.targetingOptimization.push(
          createRecommendation(
            "Targeting optimization",
            {
              type: "location_bid_reduction",
              campaign: campaign.campaign_name,
              campaign_id: campaign.campaign_id,
              location: location.location,
              location_cpa: round(location.cpa),
              campaign_cpa: round(campaign.cost_per_conversion),
              spend: round(location.spend),
              recommended_geo_bid_change: `-${cut}%`,
              action: `Reduce geo bid for ${location.location} by ${cut}%`,
              reason: `${location.location} CPA is ${round(location.cpa)}, which is more than 2x the campaign CPA ${round(campaign.cost_per_conversion)}.`
            },
            {
              spendWaste: Math.max(location.spend - location.conversions * campaign.cost_per_conversion, 0),
              cpaGap: Math.max(location.cpa - campaign.cost_per_conversion, 0) * Math.max(location.conversions, 1),
              conversionLoss: location.spend / Math.max(targetCpa, 1)
            }
          )
        );
      }
    });

    const scaleTargets = campaigns
      .filter((campaign) => campaign.cost_per_conversion > 0 && campaign.cost_per_conversion < targetCpa && campaign.conversions > 20)
      .sort((left, right) => left.cost_per_conversion - right.cost_per_conversion);

    campaigns
      .filter((campaign) => campaign.cost_per_conversion > targetCpa * 2 && campaign.cost > minSpend)
      .forEach((sourceCampaign) => {
        const targetCampaign = scaleTargets.find((campaign) => campaign.campaign_id !== sourceCampaign.campaign_id);
        if (!targetCampaign) {
          return;
        }

        const shiftPercent = clamp(Math.round((sourceCampaign.cost_per_conversion / Math.max(targetCpa, 1) - 1) * 10), 15, 25);
        const shiftValue = round(campaignDailySpend(sourceCampaign, context.rangeDays) * (shiftPercent / 100));

        if (!shiftValue) {
          return;
        }

        grouped.budgetOptimization.push(
          createRecommendation(
            "Budget optimization",
            {
              type: "budget_reallocation",
              source_campaign: sourceCampaign.campaign_name,
              source_campaign_id: sourceCampaign.campaign_id,
              target_campaign: targetCampaign.campaign_name,
              target_campaign_id: targetCampaign.campaign_id,
              source_cpa: round(sourceCampaign.cost_per_conversion),
              target_cpa: round(targetCampaign.cost_per_conversion),
              recommended_budget_shift: `₹${shiftValue}/day`,
              action: `Move ${shiftPercent}% of daily budget from ${sourceCampaign.campaign_name} to ${targetCampaign.campaign_name}`,
              reason: `${sourceCampaign.campaign_name} CPA is ${round(sourceCampaign.cost_per_conversion)}, while ${targetCampaign.campaign_name} is converting at ${round(targetCampaign.cost_per_conversion)}.`
            },
            {
              spendWaste: Math.max(sourceCampaign.cost - sourceCampaign.conversions * targetCpa, 0),
              cpaGap: Math.max(sourceCampaign.cost_per_conversion - targetCampaign.cost_per_conversion, 0) * Math.max(sourceCampaign.conversions, 1),
              conversionLoss: shiftValue / Math.max(targetCampaign.cost_per_conversion, 1) * targetCpa
            }
          )
        );
      });

    const estimatedWastedSpend = computeEstimatedWastedSpend({
      campaigns,
      keywords,
      searchTerms
    });

    const all = Object.values(grouped)
      .flat()
      .sort((left, right) => right.impact_score - left.impact_score);

    return {
      grouped,
      all,
      estimatedWastedSpend,
      breakdowns: {
        keywords: keywords.sort((left, right) => right.cost - left.cost),
        searchTerms: searchTerms.sort((left, right) => right.spend - left.spend),
        devices: devices.sort((left, right) => right.spend - left.spend),
        locations: locations.sort((left, right) => right.spend - left.spend),
        hours: hours.sort((left, right) => right.spend - left.spend)
      }
    };
  }
}

module.exports = new OptimizationEngine();
