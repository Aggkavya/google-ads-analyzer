import { insightsApi } from "../api/insightsApi.js";
import { FiltersBar } from "../components/FiltersBar.js";
import { InsightsSummaryCard } from "../components/InsightsSummaryCard.js";
import { InsightDetailPanel } from "../components/InsightDetailPanel.js";
import { RecommendationCard } from "../components/RecommendationCard.js";
import { MetricTrendChart } from "../components/MetricTrendChart.js";

function formatCurrency(value, currency = "INR") {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 0
  }).format(Number(value || 0));
}

function formatPercent(value) {
  return `${(Number(value || 0) * 100).toFixed(2)}%`;
}

function humanize(value) {
  return String(value || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function defaultFilters(currentCustomerId = "") {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 29);
  return {
    customerId: currentCustomerId,
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
    granularity: "campaign"
  };
}

function createSection(id, title, subtitle = "") {
  const section = document.createElement("section");
  section.className = "panel section-panel";
  section.id = id;
  section.innerHTML = `
    <div class="section-header">
      <div>
        <span class="eyebrow">${title}</span>
        <h2>${title}</h2>
        ${subtitle ? `<p class="muted">${subtitle}</p>` : ""}
      </div>
    </div>
  `;
  return section;
}

function createMetricCard(label, value, meta) {
  return InsightsSummaryCard({ label, value, meta });
}

function createTableCard(title, columns, rows, currencyCode = "INR") {
  const card = document.createElement("article");
  card.className = "card data-card";

  if (!rows.length) {
    card.innerHTML = `<h4>${title}</h4><p class="muted">No data available for this section.</p>`;
    return card;
  }

  const header = columns.map((column) => `<th>${column.label}</th>`).join("");
  const body = rows.map((row) => `
    <tr>
      ${columns.map((column) => {
        let value = row[column.key];
        if (column.format === "currency") {
          value = formatCurrency(value, currencyCode);
        } else if (column.format === "percent") {
          value = formatPercent(value);
        } else if (column.format === "number") {
          value = Number(value || 0).toFixed(column.digits ?? 0);
        }
        return `<td>${value ?? "-"}</td>`;
      }).join("")}
    </tr>
  `).join("");

  card.innerHTML = `
    <h4>${title}</h4>
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr>${header}</tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div>
  `;

  return card;
}

export function InsightsPage(root) {
  const state = {
    filters: defaultFilters(),
    overview: null,
    campaignDetail: null,
    selectedCampaignId: null,
    recommendationDetail: null,
    loading: false,
    error: ""
  };

  async function loadCampaign(campaignId) {
    if (!campaignId) {
      state.campaignDetail = null;
      state.selectedCampaignId = null;
      return;
    }

    state.selectedCampaignId = campaignId;
    state.campaignDetail = await insightsApi.getCampaignInsights(campaignId, state.filters);
  }

  async function loadOverview() {
    state.loading = true;
    render();
    try {
      state.overview = await insightsApi.getOverview(state.filters);
      state.filters.customerId = state.filters.customerId || state.overview.customerId || "";

      const chosenCampaignId = state.selectedCampaignId || state.overview.campaigns[0]?.campaign_id;
      await loadCampaign(chosenCampaignId);
      state.error = "";
    } catch (error) {
      state.error = error.message;
    } finally {
      state.loading = false;
      render();
    }
  }

  async function inspectInsight(insight) {
    try {
      state.recommendationDetail = await insightsApi.getRecommendationDetails(insight.id);
      render();
      document.getElementById("ai-engine")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) {
      window.alert(error.message);
    }
  }

  async function applyInsight(insight) {
    const result = await insightsApi.applyAction({
      insightId: insight.id,
      action: insight.recommended_action?.[0] || {}
    });
    await loadOverview();
    return result;
  }

  async function generateOptimization() {
    state.loading = true;
    render();
    try {
      await insightsApi.generateInsights({
        customerId: state.filters.customerId,
        campaignId: state.selectedCampaignId,
        start: state.filters.start,
        end: state.filters.end
      });
      await loadOverview();
      state.error = "";
    } catch (error) {
      state.error = error.message;
      state.loading = false;
      render();
    }
  }

  async function applyFilters() {
    await loadOverview();
  }

  async function resetWindow() {
    state.filters = defaultFilters(state.filters.customerId);
    await loadOverview();
  }

  function createHeader() {
    const card = document.createElement("section");
    card.className = "hero-card";
    card.innerHTML = `
      <div>
        <span class="eyebrow">Performance Workspace</span>
        <h2>${state.overview?.account?.accountName || "Google Ads Insights"}</h2>
        <p class="muted">This workspace now produces deterministic optimization actions. AI is limited to summarizing validated actions for reporting.</p>
      </div>
      <div class="hero-meta">
        <div>
          <span class="muted">Window</span>
          <strong>${state.overview?.startDate || state.filters.start} to ${state.overview?.endDate || state.filters.end}</strong>
        </div>
        <div>
          <span class="muted">Estimated Wasted Spend</span>
          <strong>${formatCurrency(state.overview?.estimatedWastedSpend?.total, state.overview?.summary?.currencyCode || "INR")}</strong>
        </div>
      </div>
    `;
    return card;
  }

  function createCampaignSection() {
    const section = createSection("campaigns", "Campaigns", "Click a campaign to load its full breakdown data, optimization actions, and waste analysis.");
    const list = document.createElement("div");
    list.className = "campaign-grid";

    (state.overview?.campaigns || []).forEach((campaign) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `campaign-tile ${String(state.selectedCampaignId) === String(campaign.campaign_id) ? "campaign-tile-active" : ""}`;

      button.innerHTML = `
        <div class="campaign-tile-head">
          <div>
            <strong>${campaign.campaign_name}</strong>
            <span class="muted">${campaign.channel_type || "Campaign"}</span>
          </div>
          <span class="badge">${formatPercent(campaign.ctr)} CTR</span>
        </div>
        <div class="campaign-metrics">
          <div><span class="muted">Spend</span><strong>${formatCurrency(campaign.cost, state.overview.summary.currencyCode)}</strong></div>
          <div><span class="muted">Conversions</span><strong>${Number(campaign.conversions || 0).toFixed(2)}</strong></div>
          <div><span class="muted">CPA</span><strong>${formatCurrency(campaign.cost_per_conversion, state.overview.summary.currencyCode)}</strong></div>
          <div><span class="muted">Imp Share</span><strong>${formatPercent(campaign.impression_share)}</strong></div>
        </div>
      `;

      button.addEventListener("click", async () => {
        state.loading = true;
        render();
        try {
          await loadCampaign(campaign.campaign_id);
        } finally {
          state.loading = false;
          render();
        }
      });

      list.append(button);
    });

    section.append(list);
    return section;
  }

  function createSelectedCampaignSection() {
    const section = createSection(
      "summary",
      "Selected Campaign",
      state.campaignDetail ? `${state.campaignDetail.campaignName} with metrics, wasted spend, optimization groups, and detailed targeting views.` : "Select a campaign to start."
    );

    if (!state.campaignDetail) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "No campaign selected.";
      section.append(empty);
      return section;
    }

    const stats = document.createElement("div");
    stats.className = "mini-summary-grid";
    stats.append(
      createMetricCard("Spend", formatCurrency(state.campaignDetail.metrics.totalSpend, state.campaignDetail.account?.currencyCode || "INR"), `${state.campaignDetail.metrics.impressions} impressions`),
      createMetricCard("Conversions", Number(state.campaignDetail.metrics.totalConversions || 0).toFixed(2), `${state.campaignDetail.metrics.clicks} clicks`),
      createMetricCard("CPA", formatCurrency(state.campaignDetail.metrics.cpa, state.campaignDetail.account?.currencyCode || "INR"), `CTR ${formatPercent(state.campaignDetail.metrics.ctr)}`),
      createMetricCard("Wasted Spend", formatCurrency(state.campaignDetail.estimatedWastedSpend?.total, state.campaignDetail.account?.currencyCode || "INR"), `${state.filters.start} to ${state.filters.end}`)
    );

    const narrative = document.createElement("article");
    narrative.className = "card";
    narrative.innerHTML = `
      <h4>Executive Summary</h4>
      <p>${state.campaignDetail.aiNarrative || "AI summary unavailable. Deterministic recommendations below are still valid."}</p>
    `;

    const chartGrid = document.createElement("div");
    chartGrid.className = "chart-grid";
    chartGrid.append(
      MetricTrendChart({ series: state.campaignDetail.trendSeries, metricKey: "impressions", label: "Impressions" }),
      MetricTrendChart({ series: state.campaignDetail.trendSeries, metricKey: "clicks", label: "Clicks" }),
      MetricTrendChart({ series: state.campaignDetail.trendSeries, metricKey: "conversions", label: "Conversions" }),
      MetricTrendChart({ series: state.campaignDetail.trendSeries, metricKey: "cost", label: "Spend" })
    );

    section.append(stats, narrative, chartGrid);
    return section;
  }

  function createInsightsSection() {
    const section = createSection("insights", "Detector Findings", "These are the raw detector signals that triggered the optimization engine.");
    const grid = document.createElement("div");
    grid.className = "insight-grid";

    const insights = state.campaignDetail?.insights || [];
    if (!insights.length) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "No detector findings available.";
      section.append(empty);
      return section;
    }

    insights.forEach((insight) => {
      grid.append(
        InsightDetailPanel({
          insight,
          onApply: () => applyInsight(insight),
          onInspect: () => inspectInsight(insight)
        })
      );
    });

    section.append(grid);
    return section;
  }

  function createGroupedRecommendationsSection() {
    const section = createSection("recommendations", "Optimization Actions", "Rules now output concrete, calculated actions grouped by optimization theme.");
    const groups = state.campaignDetail?.groupedRecommendations || {};
    const currencyCode = state.campaignDetail?.account?.currencyCode || "INR";

    const order = [
      ["criticalActions", "Critical Actions"],
      ["budgetOptimization", "Budget Optimization"],
      ["keywordOptimization", "Keyword Optimization"],
      ["targetingOptimization", "Targeting Optimization"],
      ["scalingOpportunities", "Scaling Opportunities"]
    ];

    order.forEach(([key, label]) => {
      const items = groups[key] || [];
      const block = document.createElement("div");
      block.className = "group-block";
      block.innerHTML = `<div class="group-header"><h3>${label}</h3><span class="badge">${items.length}</span></div>`;

      if (!items.length) {
        const empty = document.createElement("p");
        empty.className = "muted";
        empty.textContent = "No actions in this group.";
        block.append(empty);
      } else {
        const stack = document.createElement("div");
        stack.className = "list-stack";
        items.forEach((recommendation) => {
          stack.append(RecommendationCard({ recommendation: { ...recommendation, currencyCode } }));
        });
        block.append(stack);
      }

      section.append(block);
    });

    return section;
  }

  function createBreakdownSection() {
    const section = createSection("campaign-data", "Campaign Data", "Detailed breakdowns to inspect exact keywords, search terms, devices, locations, and hours behind each action.");

    if (!state.campaignDetail) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "No campaign data available.";
      section.append(empty);
      return section;
    }

    const breakdowns = state.campaignDetail.breakdowns || {};
    const currencyCode = state.campaignDetail.account?.currencyCode || "INR";
    const grid = document.createElement("div");
    grid.className = "data-grid";

    grid.append(
      createTableCard(
        "Keywords",
        [
          { label: "Keyword", key: "keyword" },
          { label: "Spend", key: "cost", format: "currency" },
          { label: "Conversions", key: "conversions", format: "number", digits: 2 },
          { label: "CPA", key: "cpa", format: "currency" },
          { label: "QS", key: "quality_score", format: "number", digits: 1 }
        ],
        (breakdowns.keywords || []).slice(0, 12),
        currencyCode
      ),
      createTableCard(
        "Search Terms",
        [
          { label: "Search Term", key: "search_term" },
          { label: "Spend", key: "spend", format: "currency" },
          { label: "Conversions", key: "conversions", format: "number", digits: 2 },
          { label: "CPA", key: "cpa", format: "currency" }
        ],
        (breakdowns.searchTerms || []).slice(0, 12),
        currencyCode
      ),
      createTableCard(
        "Devices",
        [
          { label: "Device", key: "device" },
          { label: "Spend", key: "spend", format: "currency" },
          { label: "Conversions", key: "conversions", format: "number", digits: 2 },
          { label: "CPA", key: "cpa", format: "currency" }
        ],
        breakdowns.devices || [],
        currencyCode
      ),
      createTableCard(
        "Locations",
        [
          { label: "Location", key: "location" },
          { label: "Spend", key: "spend", format: "currency" },
          { label: "Conversions", key: "conversions", format: "number", digits: 2 },
          { label: "CPA", key: "cpa", format: "currency" }
        ],
        (breakdowns.locations || []).slice(0, 10),
        currencyCode
      ),
      createTableCard(
        "Hours",
        [
          { label: "Hour", key: "hour_of_day" },
          { label: "Spend", key: "spend", format: "currency" },
          { label: "Conversions", key: "conversions", format: "number", digits: 2 },
          { label: "CPA", key: "cpa", format: "currency" }
        ],
        (breakdowns.hours || []).slice(0, 12),
        currencyCode
      )
    );

    section.append(grid);
    return section;
  }

  function createAiSection() {
    const section = createSection("ai-engine", "AI Engine", "AI is summary-only. Recommendations come from deterministic rules and calculated thresholds.");
    const grid = document.createElement("div");
    grid.className = "ai-grid";

    const usage = document.createElement("article");
    usage.className = "card";
    usage.innerHTML = `
      <h4>How AI is used</h4>
      <ul class="stack-list">
        ${(state.campaignDetail?.ai?.systems || state.overview?.ai?.systems || []).map((item) => `<li>${item}</li>`).join("")}
      </ul>
      <p class="muted">${state.campaignDetail?.ai?.summary || state.overview?.ai?.summary || ""}</p>
    `;

    const review = document.createElement("article");
    review.className = "card";
    review.innerHTML = state.recommendationDetail ? `
      <h4>Selected Detector Context</h4>
      <p>${state.recommendationDetail.estimatedImpact?.summary || "No additional explanation available."}</p>
      <pre class="json-preview">${JSON.stringify(state.recommendationDetail.estimatedImpact?.metricSnapshot || {}, null, 2)}</pre>
    ` : `
      <h4>Selected Detector Context</h4>
      <p class="muted">Open any detector finding to inspect the exact metric snapshot behind it.</p>
    `;

    grid.append(usage, review);
    section.append(grid);
    return section;
  }

  function createReportsSection() {
    const section = createSection("reports", "Reports", "Export the selected date range as a client PDF with waste, trends, and prioritized actions.");
    const card = document.createElement("article");
    card.className = "card report-card";
    card.innerHTML = `
      <h4>Client PDF Report</h4>
      <p>Includes spend, conversions, CPA, estimated wasted spend, top validated actions, and the executive summary.</p>
      <a class="button button-primary" href="${insightsApi.getReportUrl(state.filters)}" target="_blank" rel="noreferrer">Download PDF</a>
    `;
    section.append(card);
    return section;
  }

  function render() {
    root.replaceChildren();

    const shell = document.createElement("main");
    shell.className = "insights-shell";
    shell.append(
      FiltersBar({
        filters: state.filters,
        overview: state.overview,
        campaignDetail: state.campaignDetail,
        onChange: (filters) => {
          state.filters = filters;
          render();
        },
        onApplyFilters: applyFilters,
        onGenerate: generateOptimization,
        onResetWindow: resetWindow,
        reportUrl: insightsApi.getReportUrl(state.filters)
      })
    );

    const content = document.createElement("div");
    content.className = "page-content";

    if (state.error) {
      const error = document.createElement("div");
      error.className = "feedback error";
      error.textContent = state.error;
      content.append(error);
    }

    if (state.loading) {
      const loading = document.createElement("div");
      loading.className = "feedback";
      loading.textContent = "Loading Google Ads data...";
      content.append(loading);
    }

    if (state.overview) {
      const summaryStrip = document.createElement("section");
      summaryStrip.className = "summary-strip";
      summaryStrip.append(
        createMetricCard("Total Spend", formatCurrency(state.overview.summary.totalSpend, state.overview.summary.currencyCode), `${state.overview.startDate} to ${state.overview.endDate}`),
        createMetricCard("Conversions", state.overview.summary.totalConversions.toFixed(2), `Avg CPA ${formatCurrency(state.overview.summary.avgCpa, state.overview.summary.currencyCode)}`),
        createMetricCard("Avg CTR", formatPercent(state.overview.summary.avgCtr), `Impression share ${formatPercent(state.overview.summary.avgImpressionShare)}`),
        createMetricCard("Estimated Waste", formatCurrency(state.overview.estimatedWastedSpend?.total, state.overview.summary.currencyCode), `${state.overview.recentInsights.length} findings`)
      );

      content.append(
        createHeader(),
        summaryStrip,
        createCampaignSection(),
        createSelectedCampaignSection(),
        createInsightsSection(),
        createGroupedRecommendationsSection(),
        createBreakdownSection(),
        createAiSection(),
        createReportsSection()
      );
    }

    shell.append(content);
    root.append(shell);
  }

  loadOverview();
  render();
}
