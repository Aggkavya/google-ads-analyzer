const { googleAds } = require("../config/env");

const API_VERSION = "v22";
const THIRTY_DAYS = "LAST_30_DAYS";
const SEVEN_DAYS = "LAST_7_DAYS";

function toNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function microsToCurrency(value) {
  return toNumber(value) / 1_000_000;
}

function safeDivide(numerator, denominator) {
  if (!denominator) {
    return 0;
  }

  return numerator / denominator;
}

function ratioToPercent(value) {
  if (value === null || value === undefined || value === "") {
    return 0;
  }

  return toNumber(value) * 100;
}

function humanizeEnum(value) {
  return String(value || "")
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatDate(date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(date);
}

function buildDateRange(days) {
  const endDate = new Date();
  const startDate = new Date();
  startDate.setDate(endDate.getDate() - (days - 1));
  return `${formatDate(startDate)} - ${formatDate(endDate)}`;
}

function formatRefreshStatus(timeZone) {
  return `Fresh as of ${new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
    timeZoneName: "short"
  }).format(new Date())}`;
}

class GoogleAdsService {
  constructor() {
    this.tokenCache = null;
    this.responseCache = new Map();
  }

  assertConfigured() {
    const required = [
      "developerToken",
      "clientId",
      "clientSecret",
      "refreshToken",
      "customerId"
    ];

    const missing = required.filter((key) => !googleAds[key]);
    if (missing.length) {
      throw new Error(`Missing Google Ads configuration: ${missing.join(", ")}`);
    }
  }

  async getAccessToken() {
    this.assertConfigured();

    if (this.tokenCache && this.tokenCache.expiresAt > Date.now()) {
      return this.tokenCache.accessToken;
    }

    const body = new URLSearchParams({
      client_id: googleAds.clientId,
      client_secret: googleAds.clientSecret,
      refresh_token: googleAds.refreshToken,
      grant_type: "refresh_token"
    });

    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded"
      },
      body
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.access_token) {
      throw new Error(`Unable to refresh Google OAuth token (${response.status}).`);
    }

    this.tokenCache = {
      accessToken: payload.access_token,
      expiresAt: Date.now() + Math.max((toNumber(payload.expires_in, 3600) - 60) * 1000, 60_000)
    };

    return this.tokenCache.accessToken;
  }

  async withCache(key, ttlMs, loader) {
    const existing = this.responseCache.get(key);
    if (existing && existing.expiresAt > Date.now()) {
      return existing.value;
    }

    const value = await loader();
    this.responseCache.set(key, {
      value,
      expiresAt: Date.now() + ttlMs
    });
    return value;
  }

  buildHeaders(accessToken) {
    const headers = {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
      "developer-token": googleAds.developerToken
    };

    if (googleAds.loginCustomerId) {
      headers["login-customer-id"] = googleAds.loginCustomerId;
    }

    return headers;
  }

  async search(query) {
    return this.withCache(`gaql:${query}`, 60_000, async () => {
      const accessToken = await this.getAccessToken();
      const response = await fetch(
        `https://googleads.googleapis.com/${API_VERSION}/customers/${googleAds.customerId}/googleAds:search`,
        {
          method: "POST",
          headers: this.buildHeaders(accessToken),
          body: JSON.stringify({ query })
        }
      );

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message =
          payload?.error?.message ||
          payload?.error?.details?.[0]?.errors?.[0]?.message ||
          `Google Ads query failed (${response.status}).`;
        throw new Error(message);
      }

      return payload.results || [];
    });
  }

  async safeQuery(query, fallback) {
    try {
      return await this.search(query);
    } catch (_error) {
      return fallback;
    }
  }

  async getAccountInfo() {
    const rows = await this.search(
      `
        SELECT
          customer.id,
          customer.descriptive_name,
          customer.currency_code,
          customer.time_zone
        FROM customer
        LIMIT 1
      `
    );

    const customer = rows[0]?.customer || {};
    const timeZone = customer.timeZone || "UTC";

    return {
      accountId: customer.id || googleAds.customerId,
      accountName: customer.descriptiveName || "Google Ads Account",
      currencyCode: customer.currencyCode || "USD",
      timeZone
    };
  }

  async getSummary() {
    const [accountInfo, rows] = await Promise.all([
      this.getAccountInfo(),
      this.search(
        `
          SELECT
            metrics.impressions,
            metrics.clicks,
            metrics.cost_micros,
            metrics.conversions,
            metrics.conversions_value,
            metrics.ctr,
            metrics.average_cpc,
            metrics.conversions_from_interactions_rate
          FROM customer
          WHERE segments.date DURING ${THIRTY_DAYS}
        `
      )
    ]);

    const metrics = rows[0]?.metrics || {};
    const spend = microsToCurrency(metrics.costMicros);
    const conversions = toNumber(metrics.conversions);
    const conversionsValue = toNumber(metrics.conversionsValue);

    return {
      spend,
      clicks: toNumber(metrics.clicks),
      conversions,
      ctr: ratioToPercent(metrics.ctr),
      cpa: conversions ? safeDivide(spend, conversions) : null,
      roas: spend ? safeDivide(conversionsValue, spend) : null,
      conversionRate: ratioToPercent(metrics.conversionsFromInteractionsRate),
      avgCpc: microsToCurrency(metrics.averageCpc),
      impressionShare: null,
      dateRange: buildDateRange(30),
      compareLabel: "Last 30 days",
      refreshStatus: formatRefreshStatus(accountInfo.timeZone),
      currencyCode: accountInfo.currencyCode,
      accountName: accountInfo.accountName
    };
  }

  async getCampaignPerformance() {
    const [accountInfo, rows] = await Promise.all([
      this.getAccountInfo(),
      this.search(
        `
          SELECT
            campaign.id,
            campaign.name,
            campaign.status,
            campaign.advertising_channel_type,
            campaign_budget.amount_micros,
            metrics.impressions,
            metrics.clicks,
            metrics.ctr,
            metrics.cost_micros,
            metrics.conversions,
            metrics.conversions_value,
            metrics.average_cpc,
            metrics.search_impression_share
          FROM campaign
          WHERE segments.date DURING ${THIRTY_DAYS}
            AND campaign.status != 'REMOVED'
          ORDER BY metrics.cost_micros DESC
          LIMIT 20
        `
      )
    ]);

    return rows.map((row) => {
      const metrics = row.metrics || {};
      const spend = microsToCurrency(metrics.costMicros);
      const conversions = toNumber(metrics.conversions);
      const conversionsValue = toNumber(metrics.conversionsValue);
      const dailyBudget = microsToCurrency(row.campaignBudget?.amountMicros);
      const budget = dailyBudget ? dailyBudget * 30 : 0;
      const rawShare = row.metrics?.searchImpressionShare;
      const impressionShare = rawShare === undefined || rawShare === null ? null : toNumber(rawShare) * 100;

      return {
        id: row.campaign?.id || "",
        name: row.campaign?.name || "Unnamed campaign",
        status: humanizeEnum(row.campaign?.status),
        channel: humanizeEnum(row.campaign?.advertisingChannelType),
        spend,
        clicks: toNumber(metrics.clicks),
        conversions,
        ctr: ratioToPercent(metrics.ctr),
        cpa: conversions ? safeDivide(spend, conversions) : null,
        roas: spend ? safeDivide(conversionsValue, spend) : null,
        qualityScore: null,
        impressionShare,
        budget,
        dailyBudget,
        budgetUsedPct: budget ? safeDivide(spend, budget) * 100 : null,
        avgCpc: microsToCurrency(metrics.averageCpc),
        currencyCode: accountInfo.currencyCode
      };
    });
  }

  async getTrendSeries() {
    const [accountInfo, rows] = await Promise.all([
      this.getAccountInfo(),
      this.search(
        `
          SELECT
            segments.date,
            metrics.cost_micros,
            metrics.clicks,
            metrics.conversions
          FROM customer
          WHERE segments.date DURING ${SEVEN_DAYS}
          ORDER BY segments.date
        `
      )
    ]);

    return rows.map((row) => {
      const spend = microsToCurrency(row.metrics?.costMicros);
      const conversions = toNumber(row.metrics?.conversions);

      return {
        date: row.segments?.date || "",
        spend,
        conversions,
        clicks: toNumber(row.metrics?.clicks),
        cpa: conversions ? safeDivide(spend, conversions) : null,
        currencyCode: accountInfo.currencyCode
      };
    });
  }

  getKeywordStatus(keyword) {
    if (keyword.conversions === 0 && keyword.spend > 0) {
      return "Wasted spend";
    }
    if (keyword.conversionRate >= 5 || keyword.qualityScore >= 8) {
      return "Top performer";
    }
    if (keyword.qualityScore > 0 && keyword.qualityScore <= 5) {
      return "Needs review";
    }
    return "Stable";
  }

  async getKeywordPerformance() {
    const [accountInfo, rows] = await Promise.all([
      this.getAccountInfo(),
      this.search(
        `
          SELECT
            campaign.name,
            ad_group_criterion.keyword.text,
            ad_group_criterion.keyword.match_type,
            ad_group_criterion.quality_info.quality_score,
            metrics.clicks,
            metrics.ctr,
            metrics.cost_micros,
            metrics.conversions,
            metrics.conversions_from_interactions_rate
          FROM keyword_view
          WHERE segments.date DURING ${THIRTY_DAYS}
            AND metrics.impressions > 0
          ORDER BY metrics.cost_micros DESC
          LIMIT 10
        `
      )
    ]);

    return rows
      .map((row) => {
        const spend = microsToCurrency(row.metrics?.costMicros);
        const keyword = {
          keyword: row.adGroupCriterion?.keyword?.text || "Keyword",
          campaign: row.campaign?.name || "Campaign",
          matchType: humanizeEnum(row.adGroupCriterion?.keyword?.matchType),
          spend,
          clicks: toNumber(row.metrics?.clicks),
          conversions: toNumber(row.metrics?.conversions),
          ctr: ratioToPercent(row.metrics?.ctr),
          conversionRate: ratioToPercent(row.metrics?.conversionsFromInteractionsRate),
          qualityScore: toNumber(row.adGroupCriterion?.qualityInfo?.qualityScore),
          currencyCode: accountInfo.currencyCode
        };

        return {
          ...keyword,
          status: this.getKeywordStatus(keyword)
        };
      })
      .filter((keyword) => keyword.keyword);
  }

  getAdStatus(ad) {
    if (ad.conversions === 0 && ad.ctr < 1) {
      return "Replace creative";
    }
    if (ad.roas >= 4 || ad.conversions >= 5) {
      return "Winning copy";
    }
    return "Stable";
  }

  async getAdPerformance() {
    const [accountInfo, rows] = await Promise.all([
      this.getAccountInfo(),
      this.search(
        `
          SELECT
            campaign.name,
            ad_group_ad.ad.id,
            ad_group_ad.ad.type,
            metrics.ctr,
            metrics.conversions,
            metrics.conversions_value,
            metrics.cost_micros
          FROM ad_group_ad
          WHERE segments.date DURING ${THIRTY_DAYS}
            AND metrics.impressions > 0
          ORDER BY metrics.cost_micros DESC
          LIMIT 10
        `
      )
    ]);

    return rows.map((row) => {
      const spend = microsToCurrency(row.metrics?.costMicros);
      const conversionsValue = toNumber(row.metrics?.conversionsValue);
      const ad = {
        adName: `${humanizeEnum(row.adGroupAd?.ad?.type)} #${row.adGroupAd?.ad?.id || ""}`.trim(),
        campaign: row.campaign?.name || "Campaign",
        ctr: ratioToPercent(row.metrics?.ctr),
        conversions: toNumber(row.metrics?.conversions),
        roas: spend ? safeDivide(conversionsValue, spend) : 0,
        currencyCode: accountInfo.currencyCode
      };

      return {
        ...ad,
        status: this.getAdStatus(ad)
      };
    });
  }

  async getCountryNames(countryCriterionIds) {
    if (!countryCriterionIds.length) {
      return new Map();
    }

    const uniqueIds = [...new Set(countryCriterionIds.filter(Boolean))];
    const resourceNames = uniqueIds.map((id) => `'geoTargetConstants/${id}'`).join(", ");
    const rows = await this.safeQuery(
      `
        SELECT
          geo_target_constant.resource_name,
          geo_target_constant.name
        FROM geo_target_constant
        WHERE geo_target_constant.resource_name IN (${resourceNames})
      `,
      []
    );

    return new Map(
      rows.map((row) => [row.geoTargetConstant?.resourceName, row.geoTargetConstant?.name || row.geoTargetConstant?.resourceName])
    );
  }

  async getSegmentPerformance() {
    const [accountInfo, deviceRows, geoRows, hourRows] = await Promise.all([
      this.getAccountInfo(),
      this.safeQuery(
        `
          SELECT
            segments.device,
            metrics.cost_micros,
            metrics.conversions,
            metrics.ctr,
            metrics.conversions_from_interactions_rate
          FROM customer
          WHERE segments.date DURING ${THIRTY_DAYS}
            AND metrics.impressions > 0
          ORDER BY metrics.cost_micros DESC
        `,
        []
      ),
      this.safeQuery(
        `
          SELECT
            user_location_view.country_criterion_id,
            metrics.cost_micros,
            metrics.conversions,
            metrics.conversions_from_interactions_rate
          FROM user_location_view
          WHERE segments.date DURING ${THIRTY_DAYS}
            AND metrics.impressions > 0
          ORDER BY metrics.cost_micros DESC
          LIMIT 5
        `,
        []
      ),
      this.safeQuery(
        `
          SELECT
            segments.hour,
            metrics.conversions
          FROM customer
          WHERE segments.date DURING ${THIRTY_DAYS}
            AND metrics.conversions > 0
          ORDER BY segments.hour
        `,
        []
      )
    ]);

    const countryNames = await this.getCountryNames(
      geoRows.map((row) => row.userLocationView?.countryCriterionId)
    );

    const buckets = [
      { label: "00:00-03:59", start: 0, end: 3, conversions: 0 },
      { label: "04:00-07:59", start: 4, end: 7, conversions: 0 },
      { label: "08:00-11:59", start: 8, end: 11, conversions: 0 },
      { label: "12:00-15:59", start: 12, end: 15, conversions: 0 },
      { label: "16:00-19:59", start: 16, end: 19, conversions: 0 },
      { label: "20:00-23:59", start: 20, end: 23, conversions: 0 }
    ];

    hourRows.forEach((row) => {
      const hour = toNumber(row.segments?.hour, -1);
      const bucket = buckets.find((entry) => hour >= entry.start && hour <= entry.end);
      if (bucket) {
        bucket.conversions += toNumber(row.metrics?.conversions);
      }
    });

    return {
      devices: deviceRows.map((row) => ({
        name: humanizeEnum(row.segments?.device),
        spend: microsToCurrency(row.metrics?.costMicros),
        conversions: toNumber(row.metrics?.conversions),
        ctr: ratioToPercent(row.metrics?.ctr),
        conversionRate: ratioToPercent(row.metrics?.conversionsFromInteractionsRate),
        currencyCode: accountInfo.currencyCode
      })),
      geographies: geoRows.map((row) => {
        const id = row.userLocationView?.countryCriterionId;
        const resourceName = id ? `geoTargetConstants/${id}` : "";

        return {
          name: countryNames.get(resourceName) || resourceName || "Unknown",
          spend: microsToCurrency(row.metrics?.costMicros),
          conversions: toNumber(row.metrics?.conversions),
          conversionRate: ratioToPercent(row.metrics?.conversionsFromInteractionsRate),
          currencyCode: accountInfo.currencyCode
        };
      }),
      hours: buckets.filter((bucket) => bucket.conversions > 0)
    };
  }

  async getQualityScoreReport() {
    const rows = await this.safeQuery(
      `
        SELECT
          campaign.name,
          ad_group_criterion.keyword.text,
          metrics.historical_quality_score,
          metrics.historical_search_predicted_ctr,
          metrics.historical_creative_quality_score,
          metrics.historical_landing_page_quality_score,
          metrics.impressions
        FROM keyword_view
        WHERE segments.date DURING ${THIRTY_DAYS}
          AND metrics.impressions > 0
        ORDER BY metrics.impressions DESC
        LIMIT 8
      `,
      []
    );

    return rows.map((row) => ({
      entity: `${row.campaign?.name || "Campaign"} / ${row.adGroupCriterion?.keyword?.text || "Keyword"}`,
      qualityScore: toNumber(row.metrics?.historicalQualityScore),
      expectedCtr: humanizeEnum(row.metrics?.historicalSearchPredictedCtr),
      adRelevance: humanizeEnum(row.metrics?.historicalCreativeQualityScore),
      landingPageExperience: humanizeEnum(row.metrics?.historicalLandingPageQualityScore)
    }));
  }

  async getBudgetPacing() {
    const campaigns = await this.getCampaignPerformance();

    return campaigns.map((campaign) => {
      const variance = campaign.spend - toNumber(campaign.budget);
      let pacingStatus = "On pace";

      if (campaign.budget && campaign.spend > campaign.budget) {
        pacingStatus = "Overspending";
      } else if (campaign.budget && campaign.spend < campaign.budget * 0.5) {
        pacingStatus = "Underspending";
      }

      return {
        campaign: campaign.name,
        budget: campaign.budget,
        spend: campaign.spend,
        variance,
        pacingStatus,
        currencyCode: campaign.currencyCode
      };
    });
  }

  async getAccountMetadata() {
    const account = await this.getAccountInfo();

    return [
      {
        label: "Account",
        value: account.accountName,
        detail: `Customer ID ${account.accountId}`
      },
      {
        label: "Currency",
        value: account.currencyCode,
        detail: `Time zone ${account.timeZone}`
      },
      {
        label: "Login customer",
        value: googleAds.loginCustomerId || "Direct access",
        detail: "Manager account used for reads"
      }
    ];
  }

  async getRecommendations() {
    const rows = await this.safeQuery(
      `
        SELECT
          recommendation.resource_name,
          recommendation.type,
          recommendation.dismissed,
          recommendation.impact.base_metrics.clicks,
          recommendation.impact.base_metrics.conversions,
          recommendation.impact.potential_metrics.clicks,
          recommendation.impact.potential_metrics.conversions
        FROM recommendation
        WHERE recommendation.dismissed = FALSE
        LIMIT 10
      `,
      []
    );

    return rows.map((row, index) => {
      const type = humanizeEnum(row.recommendation?.type) || "Recommendation";
      const baseMetrics = row.recommendation?.impact?.baseMetrics || {};
      const potentialMetrics = row.recommendation?.impact?.potentialMetrics || {};
      const clickLift = toNumber(potentialMetrics.clicks) - toNumber(baseMetrics.clicks);
      const conversionLift = toNumber(potentialMetrics.conversions) - toNumber(baseMetrics.conversions);

      return {
        id: row.recommendation?.resourceName || `recommendation-${index}`,
        source: "Google",
        title: `${type} recommendation`,
        detail: `Recommendation type: ${type}`,
        impact: [
          clickLift ? `+${Math.round(clickLift)} clicks` : null,
          conversionLift ? `+${Math.round(conversionLift)} conversions` : null
        ]
          .filter(Boolean)
          .join(" and ") || "Potential performance impact available in Google Ads",
        priority: conversionLift > 0 ? "high" : "medium"
      };
    });
  }
}

module.exports = new GoogleAdsService();
