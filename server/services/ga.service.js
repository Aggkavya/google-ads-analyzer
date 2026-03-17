const { googleAds } = require("../config/env");

const DEFAULT_CUSTOMER_ID = googleAds.customerId;

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function microsToCurrency(value) {
  return toNumber(value) / 1_000_000;
}

function dateFilter(startDate, endDate) {
  return `segments.date BETWEEN '${startDate}' AND '${endDate}'`;
}

function humanizeEnum(value) {
  return String(value || "")
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

class GaService {
  constructor() {
    this.apiVersion = "v22";
    this.tokenCache = null;
    this.operationCount = 0;
  }

  assertConfigured() {
    const required = ["developerToken", "clientId", "clientSecret", "refreshToken"];
    const missing = required.filter((key) => !googleAds[key]);
    if (missing.length) {
      throw new Error(`Missing Google Ads configuration: ${missing.join(", ")}`);
    }
  }

  resetOperationCount() {
    this.operationCount = 0;
  }

  getOperationCount() {
    return this.operationCount;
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
      throw new Error(payload?.error_description || `OAuth refresh failed (${response.status})`);
    }

    this.tokenCache = {
      accessToken: payload.access_token,
      expiresAt: Date.now() + Math.max((toNumber(payload.expires_in, 3600) - 60) * 1000, 60_000)
    };

    return this.tokenCache.accessToken;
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

  async runGaql(query, customerId = DEFAULT_CUSTOMER_ID) {
    const accessToken = await this.getAccessToken();
    const response = await fetch(
      `https://googleads.googleapis.com/${this.apiVersion}/customers/${customerId}/googleAds:search`,
      {
        method: "POST",
        headers: this.buildHeaders(accessToken),
        body: JSON.stringify({ query })
      }
    );

    this.operationCount += 1;

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const errorMessage =
        payload?.error?.message ||
        payload?.error?.details?.[0]?.errors?.[0]?.message ||
        `Google Ads query failed (${response.status})`;
      throw new Error(errorMessage);
    }

    return payload.results || [];
  }

  async safeQuery(query, customerId, fallback = []) {
    try {
      return await this.runGaql(query, customerId);
    } catch (_error) {
      return fallback;
    }
  }

  async getAccountInfo(customerId = DEFAULT_CUSTOMER_ID) {
    const rows = await this.runGaql(
      `
        SELECT
          customer.id,
          customer.descriptive_name,
          customer.currency_code,
          customer.time_zone
        FROM customer
        LIMIT 1
      `,
      customerId
    );

    const customer = rows[0]?.customer || {};
    return {
      customerId: customer.id || customerId,
      accountName: customer.descriptiveName || "Google Ads Account",
      currencyCode: customer.currencyCode || "USD",
      timeZone: customer.timeZone || "UTC"
    };
  }

  async fetchCampaignMetrics({ customerId = DEFAULT_CUSTOMER_ID, startDate, endDate }) {
    const rows = await this.runGaql(
      `
        SELECT
          campaign.id,
          campaign.name,
          campaign.status,
          campaign.advertising_channel_type,
          campaign_budget.amount_micros,
          segments.date,
          metrics.impressions,
          metrics.clicks,
          metrics.cost_micros,
          metrics.conversions,
          metrics.ctr,
          metrics.average_cpc,
          metrics.cost_per_conversion,
          metrics.search_impression_share
        FROM campaign
        WHERE ${dateFilter(startDate, endDate)}
          AND campaign.status != 'REMOVED'
        ORDER BY segments.date DESC, metrics.cost_micros DESC
      `,
      customerId
    );

    return rows.map((row) => ({
      customer_id: toNumber(customerId),
      campaign_id: toNumber(row.campaign?.id),
      campaign_name: row.campaign?.name || "Campaign",
      channel_type: humanizeEnum(row.campaign?.advertisingChannelType),
      status: humanizeEnum(row.campaign?.status),
      date: row.segments?.date,
      impressions: toNumber(row.metrics?.impressions),
      clicks: toNumber(row.metrics?.clicks),
      cost_micros: toNumber(row.metrics?.costMicros),
      cost: microsToCurrency(row.metrics?.costMicros),
      conversions: toNumber(row.metrics?.conversions),
      ctr: toNumber(row.metrics?.ctr),
      cpc: microsToCurrency(row.metrics?.averageCpc),
      conversion_rate: toNumber(row.metrics?.conversions)
        ? toNumber(row.metrics?.conversions) / Math.max(toNumber(row.metrics?.clicks), 1)
        : 0,
      cost_per_conversion: microsToCurrency(row.metrics?.costPerConversion),
      impression_share: row.metrics?.searchImpressionShare === null || row.metrics?.searchImpressionShare === undefined
        ? null
        : toNumber(row.metrics?.searchImpressionShare),
      budget_micros: toNumber(row.campaignBudget?.amountMicros)
    }));
  }

  async fetchKeywordMetrics({ customerId = DEFAULT_CUSTOMER_ID, startDate, endDate }) {
    const rows = await this.safeQuery(
      `
        SELECT
          campaign.id,
          campaign.name,
          ad_group.id,
          ad_group.name,
          ad_group_criterion.criterion_id,
          ad_group_criterion.keyword.text,
          ad_group_criterion.keyword.match_type,
          ad_group_criterion.quality_info.quality_score,
          segments.date,
          metrics.impressions,
          metrics.clicks,
          metrics.cost_micros,
          metrics.conversions,
          metrics.ctr,
          metrics.average_cpc,
          metrics.cost_per_conversion
        FROM keyword_view
        WHERE ${dateFilter(startDate, endDate)}
          AND metrics.impressions > 0
        ORDER BY segments.date DESC, metrics.cost_micros DESC
      `,
      customerId,
      []
    );

    return rows.map((row) => ({
      customer_id: toNumber(customerId),
      campaign_id: toNumber(row.campaign?.id),
      campaign_name: row.campaign?.name || "Campaign",
      ad_group_id: toNumber(row.adGroup?.id),
      ad_group_name: row.adGroup?.name || "Ad Group",
      keyword_id: toNumber(row.adGroupCriterion?.criterionId),
      keyword_text: row.adGroupCriterion?.keyword?.text || "",
      match_type: humanizeEnum(row.adGroupCriterion?.keyword?.matchType),
      quality_score: toNumber(row.adGroupCriterion?.qualityInfo?.qualityScore),
      date: row.segments?.date,
      impressions: toNumber(row.metrics?.impressions),
      clicks: toNumber(row.metrics?.clicks),
      cost_micros: toNumber(row.metrics?.costMicros),
      cost: microsToCurrency(row.metrics?.costMicros),
      conversions: toNumber(row.metrics?.conversions),
      ctr: toNumber(row.metrics?.ctr),
      cpc: microsToCurrency(row.metrics?.averageCpc),
      conversion_rate: toNumber(row.metrics?.conversions)
        ? toNumber(row.metrics?.conversions) / Math.max(toNumber(row.metrics?.clicks), 1)
        : 0,
      cost_per_conversion: microsToCurrency(row.metrics?.costPerConversion)
    }));
  }

  async fetchAdMetrics({ customerId = DEFAULT_CUSTOMER_ID, startDate, endDate }) {
    const rows = await this.safeQuery(
      `
        SELECT
          campaign.id,
          campaign.name,
          ad_group.id,
          ad_group_ad.ad.id,
          ad_group_ad.ad.type,
          segments.date,
          metrics.impressions,
          metrics.clicks,
          metrics.cost_micros,
          metrics.conversions,
          metrics.ctr,
          metrics.average_cpc,
          metrics.cost_per_conversion
        FROM ad_group_ad
        WHERE ${dateFilter(startDate, endDate)}
          AND metrics.impressions > 0
        ORDER BY segments.date DESC, metrics.cost_micros DESC
      `,
      customerId,
      []
    );

    return rows.map((row) => ({
      customer_id: toNumber(customerId),
      campaign_id: toNumber(row.campaign?.id),
      campaign_name: row.campaign?.name || "Campaign",
      ad_group_id: toNumber(row.adGroup?.id),
      ad_id: toNumber(row.adGroupAd?.ad?.id),
      ad_name: `${humanizeEnum(row.adGroupAd?.ad?.type)} #${row.adGroupAd?.ad?.id || ""}`.trim(),
      ad_type: humanizeEnum(row.adGroupAd?.ad?.type),
      date: row.segments?.date,
      impressions: toNumber(row.metrics?.impressions),
      clicks: toNumber(row.metrics?.clicks),
      cost_micros: toNumber(row.metrics?.costMicros),
      cost: microsToCurrency(row.metrics?.costMicros),
      conversions: toNumber(row.metrics?.conversions),
      ctr: toNumber(row.metrics?.ctr),
      cpc: microsToCurrency(row.metrics?.averageCpc),
      conversion_rate: toNumber(row.metrics?.conversions)
        ? toNumber(row.metrics?.conversions) / Math.max(toNumber(row.metrics?.clicks), 1)
        : 0,
      cost_per_conversion: microsToCurrency(row.metrics?.costPerConversion)
    }));
  }

  async fetchDeviceSegments({ customerId = DEFAULT_CUSTOMER_ID, startDate, endDate }) {
    const rows = await this.safeQuery(
      `
        SELECT
          campaign.id,
          campaign.name,
          segments.device,
          metrics.impressions,
          metrics.clicks,
          metrics.cost_micros,
          metrics.conversions
        FROM campaign
        WHERE ${dateFilter(startDate, endDate)}
          AND metrics.impressions > 0
      `,
      customerId,
      []
    );

    return rows.map((row) => ({
      campaign_id: toNumber(row.campaign?.id),
      campaign_name: row.campaign?.name || "Campaign",
      device: humanizeEnum(row.segments?.device),
      impressions: toNumber(row.metrics?.impressions),
      clicks: toNumber(row.metrics?.clicks),
      cost_micros: toNumber(row.metrics?.costMicros),
      cost: microsToCurrency(row.metrics?.costMicros),
      conversions: toNumber(row.metrics?.conversions),
      ctr: toNumber(row.metrics?.clicks) / Math.max(toNumber(row.metrics?.impressions), 1),
      conversion_rate: toNumber(row.metrics?.conversions) / Math.max(toNumber(row.metrics?.clicks), 1)
    }));
  }

  async fetchLocationSegments({ customerId = DEFAULT_CUSTOMER_ID, startDate, endDate }) {
    const rows = await this.safeQuery(
      `
        SELECT
          campaign.id,
          campaign.name,
          geographic_view.country_criterion_id,
          metrics.impressions,
          metrics.clicks,
          metrics.cost_micros,
          metrics.conversions
        FROM geographic_view
        WHERE ${dateFilter(startDate, endDate)}
          AND metrics.impressions > 0
        ORDER BY metrics.cost_micros DESC
      `,
      customerId,
      []
    );

    return rows.map((row) => ({
      campaign_id: toNumber(row.campaign?.id),
      campaign_name: row.campaign?.name || "Campaign",
      location_id: row.geographicView?.countryCriterionId || "unknown",
      location: `Geo ${row.geographicView?.countryCriterionId || "unknown"}`,
      impressions: toNumber(row.metrics?.impressions),
      clicks: toNumber(row.metrics?.clicks),
      cost_micros: toNumber(row.metrics?.costMicros),
      cost: microsToCurrency(row.metrics?.costMicros),
      conversions: toNumber(row.metrics?.conversions),
      ctr: toNumber(row.metrics?.clicks) / Math.max(toNumber(row.metrics?.impressions), 1),
      conversion_rate: toNumber(row.metrics?.conversions) / Math.max(toNumber(row.metrics?.clicks), 1)
    }));
  }

  async fetchHourlyPerformance({ customerId = DEFAULT_CUSTOMER_ID, startDate, endDate }) {
    const rows = await this.safeQuery(
      `
        SELECT
          campaign.id,
          campaign.name,
          segments.hour,
          metrics.impressions,
          metrics.clicks,
          metrics.conversions,
          metrics.cost_micros
        FROM campaign
        WHERE ${dateFilter(startDate, endDate)}
          AND metrics.impressions > 0
        ORDER BY campaign.id ASC, segments.hour ASC
      `,
      customerId,
      []
    );

    return rows.map((row) => ({
      campaign_id: toNumber(row.campaign?.id),
      campaign_name: row.campaign?.name || "Campaign",
      hour: toNumber(row.segments?.hour),
      impressions: toNumber(row.metrics?.impressions),
      clicks: toNumber(row.metrics?.clicks),
      conversions: toNumber(row.metrics?.conversions),
      cost_micros: toNumber(row.metrics?.costMicros),
      cost: microsToCurrency(row.metrics?.costMicros),
      conversion_rate: toNumber(row.metrics?.conversions) / Math.max(toNumber(row.metrics?.clicks), 1)
    }));
  }

  async fetchSearchTermMetrics({ customerId = DEFAULT_CUSTOMER_ID, startDate, endDate }) {
    const rows = await this.safeQuery(
      `
        SELECT
          campaign.id,
          campaign.name,
          search_term_view.search_term,
          metrics.impressions,
          metrics.clicks,
          metrics.cost_micros,
          metrics.conversions
        FROM search_term_view
        WHERE ${dateFilter(startDate, endDate)}
          AND metrics.clicks > 0
        ORDER BY metrics.cost_micros DESC
      `,
      customerId,
      []
    );

    return rows.map((row) => ({
      campaign_id: toNumber(row.campaign?.id),
      campaign_name: row.campaign?.name || "Campaign",
      search_term: row.searchTermView?.searchTerm || "",
      impressions: toNumber(row.metrics?.impressions),
      clicks: toNumber(row.metrics?.clicks),
      cost_micros: toNumber(row.metrics?.costMicros),
      cost: microsToCurrency(row.metrics?.costMicros),
      conversions: toNumber(row.metrics?.conversions),
      cpa: toNumber(row.metrics?.conversions)
        ? microsToCurrency(row.metrics?.costMicros) / toNumber(row.metrics?.conversions)
        : microsToCurrency(row.metrics?.costMicros)
    }));
  }

  async fetchRecommendations({ customerId = DEFAULT_CUSTOMER_ID }) {
    return this.safeQuery(
      `
        SELECT
          recommendation.resource_name,
          recommendation.type,
          recommendation.dismissed
        FROM recommendation
        WHERE recommendation.dismissed = FALSE
        LIMIT 10
      `,
      customerId,
      []
    );
  }
}

module.exports = new GaService();
