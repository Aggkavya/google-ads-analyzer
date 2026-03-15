let activeCurrencyCode = "USD";

function formatCurrency(value, currencyCode = activeCurrencyCode) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "-";
  }

  const amount = Number(value);
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currencyCode,
    maximumFractionDigits: amount >= 100 ? 0 : 2
  }).format(amount);
}

function formatNumber(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "-";
  }

  return new Intl.NumberFormat("en-US").format(Number(value));
}

function formatPercent(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "-";
  }

  return `${Number(value).toFixed(2)}%`;
}

function formatMultiplier(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "-";
  }

  return `${Number(value).toFixed(2)}x`;
}

function createNode(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function buildMetricRow(label, value) {
  const row = createNode("div", "metric-row");
  row.append(createNode("span", "metric-label", label));
  row.append(createNode("strong", "metric-value", value));
  return row;
}

function buildPill(text, tone) {
  return createNode("span", `pill ${tone}`, text);
}

function mapPriorityTone(priority) {
  if (priority === "high") {
    return "pill-high";
  }
  if (priority === "medium") {
    return "pill-medium";
  }
  return "pill-good";
}

function mapSeverityTone(severity) {
  if (severity === "high") {
    return "pill-high";
  }
  return "pill-medium";
}

function mapPacingTone(status) {
  if (status === "Overspending") {
    return "pill-overspending";
  }
  if (status === "Underspending") {
    return "pill-underspending";
  }
  return "pill-onpace";
}

function mapKeywordTone(status) {
  if (status === "Top performer") {
    return "pill-top";
  }
  if (status === "Wasted spend") {
    return "pill-high";
  }
  return "pill-review";
}

function mapAdTone(status) {
  if (status === "Winning copy" || status === "Stable") {
    return "pill-good";
  }
  return "pill-replace";
}

function renderCardStack(containerId, items, builder) {
  const container = document.getElementById(containerId);
  container.replaceChildren();

  if (!items || !items.length) {
    container.appendChild(createNode("div", "empty-state subtle", "No live data available for this section."));
    return;
  }

  items.forEach((item) => {
    container.appendChild(builder(item));
  });
}

function renderSummary(summary) {
  activeCurrencyCode = summary.currencyCode || "USD";

  const cards = [
    {
      label: "Spend",
      value: formatCurrency(summary.spend),
      meta: summary.compareLabel
    },
    {
      label: "Conversions",
      value: formatNumber(summary.conversions),
      meta: `CVR ${formatPercent(summary.conversionRate)}`
    },
    {
      label: "ROAS",
      value: formatMultiplier(summary.roas),
      meta: `CPA ${formatCurrency(summary.cpa)}`
    },
    {
      label: "CTR",
      value: formatPercent(summary.ctr),
      meta: `Avg CPC ${formatCurrency(summary.avgCpc)}`
    },
    {
      label: "Impression Share",
      value: formatPercent(summary.impressionShare),
      meta: `${formatNumber(summary.clicks)} clicks`
    }
  ];

  const container = document.getElementById("summaryCards");
  container.replaceChildren();
  const template = document.getElementById("summaryCardTemplate");

  cards.forEach((card) => {
    const fragment = template.content.cloneNode(true);
    fragment.querySelector(".summary-label").textContent = card.label;
    fragment.querySelector(".summary-value").textContent = card.value;
    fragment.querySelector(".summary-meta").textContent = card.meta;
    container.appendChild(fragment);
  });

  document.getElementById("refreshStatus").textContent = summary.refreshStatus || "Live Google Ads data loaded.";
  document.getElementById("dateRange").textContent = summary.dateRange || "Last 30 days";
}

function renderCampaignTable(campaigns) {
  const tbody = document.getElementById("campaignTable");
  tbody.replaceChildren();

  if (!campaigns.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 10;
    cell.textContent = "No campaign data available.";
    row.appendChild(cell);
    tbody.appendChild(row);
    return;
  }

  campaigns.forEach((campaign) => {
    const row = document.createElement("tr");
    const values = [
      campaign.name,
      campaign.status,
      formatCurrency(campaign.spend, campaign.currencyCode),
      formatNumber(campaign.clicks),
      formatNumber(campaign.conversions),
      formatPercent(campaign.ctr),
      campaign.cpa === null ? "-" : formatCurrency(campaign.cpa, campaign.currencyCode),
      formatMultiplier(campaign.roas),
      campaign.qualityScore === null ? "-" : String(campaign.qualityScore),
      campaign.budgetUsedPct === null ? "-" : `${campaign.budgetUsedPct.toFixed(0)}%`
    ];

    values.forEach((value) => {
      row.appendChild(createNode("td", "", value));
    });

    tbody.appendChild(row);
  });
}

function buildTrendCard(trend) {
  const card = createNode("article", "item-card");
  const titleRow = createNode("div", "item-title-row");
  titleRow.append(createNode("div", "item-title", trend.date));
  titleRow.append(createNode("div", "tag", formatCurrency(trend.spend, trend.currencyCode)));
  card.append(titleRow);

  const metrics = createNode("div", "metric-list");
  metrics.append(buildMetricRow("Conversions", formatNumber(trend.conversions)));
  metrics.append(buildMetricRow("Clicks", formatNumber(trend.clicks)));
  metrics.append(buildMetricRow("CPA", formatCurrency(trend.cpa, trend.currencyCode)));
  card.append(metrics);
  return card;
}

function buildKeywordCard(item) {
  const card = createNode("article", "item-card");
  const titleRow = createNode("div", "item-title-row");
  const left = createNode("div");
  left.append(createNode("div", "item-title", item.keyword));
  left.append(createNode("div", "item-subtitle", `${item.campaign} • ${item.matchType}`));
  titleRow.append(left);
  titleRow.append(buildPill(item.status, mapKeywordTone(item.status)));
  card.append(titleRow);

  const metrics = createNode("div", "metric-list");
  metrics.append(buildMetricRow("Spend", formatCurrency(item.spend, item.currencyCode)));
  metrics.append(buildMetricRow("CTR", formatPercent(item.ctr)));
  metrics.append(buildMetricRow("Conv. rate", formatPercent(item.conversionRate)));
  metrics.append(buildMetricRow("Quality score", item.qualityScore ? String(item.qualityScore) : "-"));
  card.append(metrics);
  return card;
}

function buildAdCard(item) {
  const card = createNode("article", "item-card");
  const titleRow = createNode("div", "item-title-row");
  const left = createNode("div");
  left.append(createNode("div", "item-title", item.adName));
  left.append(createNode("div", "item-subtitle", item.campaign));
  titleRow.append(left);
  titleRow.append(buildPill(item.status, mapAdTone(item.status)));
  card.append(titleRow);

  const metrics = createNode("div", "metric-list");
  metrics.append(buildMetricRow("CTR", formatPercent(item.ctr)));
  metrics.append(buildMetricRow("Conversions", formatNumber(item.conversions)));
  metrics.append(buildMetricRow("ROAS", formatMultiplier(item.roas)));
  card.append(metrics);
  return card;
}

function buildBudgetCard(item) {
  const card = createNode("article", "item-card");
  const titleRow = createNode("div", "item-title-row");
  titleRow.append(createNode("div", "item-title", item.campaign));
  titleRow.append(buildPill(item.pacingStatus, mapPacingTone(item.pacingStatus)));
  card.append(titleRow);

  const metrics = createNode("div", "metric-list");
  metrics.append(buildMetricRow("Budget", formatCurrency(item.budget, item.currencyCode)));
  metrics.append(buildMetricRow("Spend", formatCurrency(item.spend, item.currencyCode)));
  metrics.append(buildMetricRow("Variance", formatCurrency(item.variance, item.currencyCode)));
  card.append(metrics);

  const ratio = item.budget ? Math.min((item.spend / item.budget) * 100, 100) : 0;
  const barRow = createNode("div", "bar-row");
  barRow.append(createNode("span", "tag", item.budget ? `${ratio.toFixed(0)}% of budget consumed` : "No budget available"));
  const bar = createNode("div", "bar");
  const fill = createNode(
    "div",
    `bar-fill ${item.pacingStatus === "Overspending" ? "danger" : item.pacingStatus === "Underspending" ? "warn" : ""}`
  );
  fill.style.width = `${ratio}%`;
  bar.append(fill);
  barRow.append(bar);
  card.append(barRow);
  return card;
}

function buildSegmentCard(item, metrics) {
  const card = createNode("article", "item-card");
  const titleRow = createNode("div", "item-title-row");
  titleRow.append(createNode("div", "item-title", item.name || item.label));
  titleRow.append(createNode("div", "tag", metrics.tag));
  card.append(titleRow);

  const metricList = createNode("div", "metric-list");
  metrics.rows.forEach((row) => {
    metricList.append(buildMetricRow(row.label, row.value));
  });
  card.append(metricList);

  if (metrics.barValue !== undefined) {
    const bar = createNode("div", "bar");
    const fill = createNode("div", "bar-fill");
    fill.style.width = `${metrics.barValue}%`;
    bar.append(fill);
    card.append(bar);
  }

  return card;
}

function buildQualityCard(item) {
  const card = createNode("article", "item-card");
  const titleRow = createNode("div", "item-title-row");
  titleRow.append(createNode("div", "item-title", item.entity));
  titleRow.append(
    buildPill(
      item.qualityScore ? `QS ${item.qualityScore}` : "QS -",
      item.qualityScore >= 7 ? "pill-good" : item.qualityScore >= 5 ? "pill-medium" : "pill-high"
    )
  );
  card.append(titleRow);

  const metrics = createNode("div", "metric-list");
  metrics.append(buildMetricRow("Expected CTR", item.expectedCtr || "-"));
  metrics.append(buildMetricRow("Ad relevance", item.adRelevance || "-"));
  metrics.append(buildMetricRow("Landing page", item.landingPageExperience || "-"));
  card.append(metrics);
  return card;
}

function buildAccountCard(item) {
  const card = createNode("article", "item-card");
  const titleRow = createNode("div", "item-title-row");
  titleRow.append(createNode("div", "item-title", item.label));
  titleRow.append(createNode("div", "tag", item.value));
  card.append(titleRow);
  card.append(createNode("p", "subtle", item.detail));
  return card;
}

function buildRecommendationCard(item) {
  const card = createNode("article", "item-card");
  const titleRow = createNode("div", "item-title-row");
  const left = createNode("div");
  left.append(createNode("div", "item-title", item.title));
  left.append(createNode("div", "item-subtitle", item.source));
  titleRow.append(left);
  titleRow.append(buildPill(item.priority, mapPriorityTone(item.priority)));
  card.append(titleRow);

  const metrics = createNode("div", "metric-list");
  metrics.append(buildMetricRow("Why", item.detail));
  metrics.append(buildMetricRow("Impact", item.impact));
  card.append(metrics);
  return card;
}

function buildAlertCard(item) {
  const card = createNode("article", "item-card");
  const titleRow = createNode("div", "item-title-row");
  titleRow.append(createNode("div", "item-title", item.category));
  titleRow.append(buildPill(item.severity, mapSeverityTone(item.severity)));
  card.append(titleRow);
  card.append(createNode("p", "subtle", item.message));
  return card;
}

function buildSummaryLineCard(text) {
  const card = createNode("article", "item-card");
  card.append(createNode("p", "subtle", text));
  return card;
}

function buildFindingCard(item) {
  const card = createNode("article", "item-card");
  const titleRow = createNode("div", "item-title-row");
  const left = createNode("div");
  left.append(createNode("div", "item-title", item.name));
  left.append(createNode("div", "item-subtitle", item.type || item.campaign || "Insight"));
  titleRow.append(left);
  titleRow.append(buildPill(item.severity || item.impact || "medium", mapSeverityTone(item.severity || item.impact)));
  card.append(titleRow);

  const metrics = createNode("div", "metric-list");
  if (item.detail) {
    metrics.append(buildMetricRow("Why", item.detail));
  }
  if (item.spend !== undefined) {
    metrics.append(buildMetricRow("Spend", formatCurrency(item.spend)));
  }
  if (item.conversions !== undefined) {
    metrics.append(buildMetricRow("Conversions", formatNumber(item.conversions)));
  }
  if (item.cpa !== undefined && item.cpa !== null) {
    metrics.append(buildMetricRow("CPA", formatCurrency(item.cpa)));
  }
  if (item.roas !== undefined && item.roas !== null) {
    metrics.append(buildMetricRow("ROAS", formatMultiplier(item.roas)));
  }
  card.append(metrics);
  return card;
}

function buildOpportunityCard(item) {
  const card = createNode("article", "item-card");
  const titleRow = createNode("div", "item-title-row");
  titleRow.append(createNode("div", "item-title", item.name));
  titleRow.append(buildPill(item.impact || "medium", mapPriorityTone(item.impact || "medium")));
  card.append(titleRow);
  card.append(createNode("p", "subtle", item.detail));
  return card;
}

function setFeedback(message, isError = false) {
  const feedback = document.getElementById("feedback");
  feedback.textContent = message;
  feedback.style.color = isError ? "var(--danger)" : "";
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload.message || `Request failed for ${url}`);
  }

  return payload;
}

async function loadHealth() {
  const health = await fetchJson("/api/health");
  document.getElementById("apiStatus").textContent = health.ok ? "Connected" : "Unavailable";
}

function wireExportLinks(exportsConfig) {
  const campaignExport = exportsConfig.find((item) => item.id === "campaigns-csv");
  const dashboardExport = exportsConfig.find((item) => item.id === "dashboard-json");
  const reportExport = exportsConfig.find((item) => item.id === "client-pdf");

  if (campaignExport) {
    document.getElementById("exportCampaigns").href = campaignExport.endpoint;
  }
  if (dashboardExport) {
    document.getElementById("exportDashboard").href = dashboardExport.endpoint;
  }
  if (reportExport) {
    document.getElementById("exportReport").href = reportExport.endpoint;
  }
}

async function loadDashboard() {
  const dashboard = await fetchJson("/api/dashboard");

  renderSummary(dashboard.summary);
  renderCampaignTable(dashboard.campaigns || []);
  renderCardStack("trendList", dashboard.trends || [], buildTrendCard);
  renderCardStack("keywordList", dashboard.keywordPerformance || [], buildKeywordCard);
  renderCardStack("adList", dashboard.adPerformance || [], buildAdCard);
  renderCardStack("budgetList", dashboard.budgetPacing || [], buildBudgetCard);
  renderCardStack("deviceList", dashboard.segments?.devices || [], (item) =>
    buildSegmentCard(item, {
      tag: formatCurrency(item.spend, item.currencyCode),
      rows: [
        { label: "Conversions", value: formatNumber(item.conversions) },
        { label: "CTR", value: formatPercent(item.ctr) },
        { label: "Conv. rate", value: formatPercent(item.conversionRate) }
      ],
      barValue: Math.min((Number(item.conversionRate) || 0) * 12, 100)
    })
  );
  renderCardStack("geoList", dashboard.segments?.geographies || [], (item) =>
    buildSegmentCard(item, {
      tag: formatCurrency(item.spend, item.currencyCode),
      rows: [
        { label: "Conversions", value: formatNumber(item.conversions) },
        { label: "Conv. rate", value: formatPercent(item.conversionRate) }
      ],
      barValue: Math.min((Number(item.conversionRate) || 0) * 15, 100)
    })
  );
  renderCardStack("hourList", dashboard.segments?.hours || [], (item) =>
    buildSegmentCard(item, {
      tag: `${formatNumber(item.conversions)} conv.`,
      rows: [{ label: "Time block", value: item.label }],
      barValue: Math.min((Number(item.conversions) / 50) * 100, 100)
    })
  );
  renderCardStack("qualityList", dashboard.qualityScoreReport || [], buildQualityCard);
  renderCardStack("accountList", dashboard.accountInfo || [], buildAccountCard);
  renderCardStack("executiveSummaryList", dashboard.insights?.executiveSummary || [], buildSummaryLineCard);
  renderCardStack(
    "underperformerList",
    [
      ...(dashboard.insights?.underperformingCampaigns || []),
      ...(dashboard.insights?.underperformingKeywords || []),
      ...(dashboard.insights?.underperformingAds || [])
    ].slice(0, 6),
    buildFindingCard
  );
  renderCardStack("opportunityList", dashboard.insights?.opportunities || [], buildOpportunityCard);
  wireExportLinks(dashboard.exports || []);
}

async function loadRecommendations() {
  const payload = await fetchJson("/api/recommendations");
  renderCardStack("recommendationList", payload.recommendations || [], buildRecommendationCard);
  renderCardStack("alertList", payload.alerts || [], buildAlertCard);
}

async function init() {
  try {
    await Promise.all([loadHealth(), loadDashboard(), loadRecommendations()]);
    setFeedback("Live Google Ads data loaded successfully.");
  } catch (error) {
    setFeedback(error.message, true);
    document.getElementById("apiStatus").textContent = "Error";
  }
}

init();
