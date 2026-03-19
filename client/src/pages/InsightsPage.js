import { insightsApi } from "../api/insightsApi.js";
import { FiltersBar } from "../components/FiltersBar.js";
import { InsightsSummaryCard } from "../components/InsightsSummaryCard.js";
import { InsightDetailPanel } from "../components/InsightDetailPanel.js";
import { RecommendationCard } from "../components/RecommendationCard.js";
import { MetricTrendChart } from "../components/MetricTrendChart.js";
import { limitsReference, objectiveSheets } from "../data/toolkitData.js";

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

function defaultFilters(currentCustomerId = "") {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 29);
  return {
    customerId: currentCustomerId,
    objective: "sales_conversions",
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
    granularity: "campaign"
  };
}

function getStoredClientInfo() {
  const fallback = {
    client_name: "",
    industry: "",
    account_manager: "",
    monthly_budget: ""
  };

  try {
    const parsed = JSON.parse(localStorage.getItem("client_info") || "{}");
    return { ...fallback, ...parsed };
  } catch (_error) {
    return fallback;
  }
}

function getViewFromHash() {
  const raw = window.location.hash.replace("#", "").trim();
  const allowed = new Set(["dashboard", "campaigns", "waste", "recommendations", "toolkit", "reports"]);
  return allowed.has(raw) ? raw : "dashboard";
}

function setViewHash(view) {
  if (window.location.hash.replace("#", "") !== view) {
    window.location.hash = view;
  }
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
      ${columns
        .map((column) => {
          let value = row[column.key];
          if (column.format === "currency") {
            value = formatCurrency(value, currencyCode);
          } else if (column.format === "percent") {
            value = formatPercent(value);
          } else if (column.format === "number") {
            value = Number(value || 0).toFixed(column.digits ?? 0);
          }
          return `<td>${value ?? "-"}</td>`;
        })
        .join("")}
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
    error: "",
    activeView: getViewFromHash(),
    clientInfo: getStoredClientInfo()
  };

  let hashHandlerAttached = false;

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
      state.activeView = "campaigns";
      setViewHash("campaigns");
      render();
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
        end: state.filters.end,
        objective: state.filters.objective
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

  function onClientInfoChange(next) {
    state.clientInfo = next;
    localStorage.setItem("client_info", JSON.stringify(next));
    render();
  }

  function createHero() {
    const card = document.createElement("section");
    card.className = "hero-card";

    const profile = state.overview?.objectiveProfile;
    card.innerHTML = `
      <div>
        <span class="eyebrow">Professional Campaign Framework</span>
        <h2>${state.overview?.account?.accountName || "Google Ads Master Toolkit"}</h2>
        <p class="muted">${profile?.description || "Campaign optimization with deterministic waste detection and objective-aligned thresholds."}</p>
      </div>
      <div class="hero-meta">
        <div>
          <span class="muted">Date Range</span>
          <strong>${state.overview?.startDate || state.filters.start} to ${state.overview?.endDate || state.filters.end}</strong>
        </div>
        <div>
          <span class="muted">Objective</span>
          <strong>${profile?.label || "Sales / Conversions"}</strong>
        </div>
      </div>
    `;
    return card;
  }

  function createSummaryStrip() {
    const summary = document.createElement("section");
    summary.className = "summary-strip";
    summary.append(
      createMetricCard(
        "Total Spend",
        formatCurrency(state.overview.summary.totalSpend, state.overview.summary.currencyCode),
        `${state.overview.startDate} to ${state.overview.endDate}`
      ),
      createMetricCard(
        "Conversions",
        state.overview.summary.totalConversions.toFixed(2),
        `Avg CPA ${formatCurrency(state.overview.summary.avgCpa, state.overview.summary.currencyCode)}`
      ),
      createMetricCard(
        "Estimated Wasted Spend",
        formatCurrency(state.overview.estimatedWastedSpend?.total, state.overview.summary.currencyCode),
        `${state.overview.wasteDetections?.length || 0} waste flags`
      ),
      createMetricCard(
        "Objective Sheet",
        state.overview.objectiveProfile?.sheet || "-",
        state.overview.objectiveProfile?.label || ""
      )
    );
    return summary;
  }

  function createCampaignGrid() {
    const section = createSection(
      "campaign-grid",
      "Campaigns",
      "Choose a campaign to inspect full metrics, waste evidence, and optimization actions."
    );

    const grid = document.createElement("div");
    grid.className = "campaign-grid";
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
          <div><span class="muted">Conv</span><strong>${Number(campaign.conversions || 0).toFixed(2)}</strong></div>
          <div><span class="muted">CPA</span><strong>${formatCurrency(campaign.cost_per_conversion, state.overview.summary.currencyCode)}</strong></div>
          <div><span class="muted">Imp Share</span><strong>${formatPercent(campaign.impression_share)}</strong></div>
        </div>
      `;
      button.addEventListener("click", async () => {
        state.loading = true;
        render();
        try {
          await loadCampaign(campaign.campaign_id);
          state.activeView = "campaigns";
          setViewHash("campaigns");
        } finally {
          state.loading = false;
          render();
        }
      });
      grid.append(button);
    });

    section.append(grid);
    return section;
  }

  function createDashboardView() {
    const wrap = document.createElement("div");
    wrap.className = "page-block";
    wrap.append(createHero(), createSummaryStrip(), createCampaignGrid());

    if (state.campaignDetail) {
      const trends = createSection("dashboard-trends", "Performance Trends", "Current selected campaign trends.");
      const chartGrid = document.createElement("div");
      chartGrid.className = "chart-grid";
      chartGrid.append(
        MetricTrendChart({ series: state.campaignDetail.trendSeries, metricKey: "impressions", label: "Impressions" }),
        MetricTrendChart({ series: state.campaignDetail.trendSeries, metricKey: "clicks", label: "Clicks" }),
        MetricTrendChart({ series: state.campaignDetail.trendSeries, metricKey: "conversions", label: "Conversions" }),
        MetricTrendChart({ series: state.campaignDetail.trendSeries, metricKey: "cost", label: "Spend" })
      );
      trends.append(chartGrid);
      wrap.append(trends);
    }

    return wrap;
  }

  function createCampaignsView() {
    const wrap = document.createElement("div");
    wrap.className = "page-block";
    wrap.append(createCampaignGrid());

    if (!state.campaignDetail) {
      const empty = createSection("campaign-empty", "Campaign Detail", "Select a campaign to load detailed data.");
      wrap.append(empty);
      return wrap;
    }

    const detail = createSection("campaign-detail", "Campaign Detail", `${state.campaignDetail.campaignName} full data view.`);
    const mini = document.createElement("div");
    mini.className = "mini-summary-grid";
    mini.append(
      createMetricCard("Spend", formatCurrency(state.campaignDetail.metrics.totalSpend, state.campaignDetail.account?.currencyCode || "INR"), `${state.campaignDetail.metrics.impressions} impressions`),
      createMetricCard("Conversions", Number(state.campaignDetail.metrics.totalConversions || 0).toFixed(2), `${state.campaignDetail.metrics.clicks} clicks`),
      createMetricCard("CPA", formatCurrency(state.campaignDetail.metrics.cpa, state.campaignDetail.account?.currencyCode || "INR"), `CTR ${formatPercent(state.campaignDetail.metrics.ctr)}`),
      createMetricCard("Waste", formatCurrency(state.campaignDetail.estimatedWastedSpend?.total, state.campaignDetail.account?.currencyCode || "INR"), `${state.filters.start} to ${state.filters.end}`)
    );
    detail.append(mini);

    const insightsSection = createSection("detectors", "Detector Findings", "Raw detector findings used as analysis evidence.");
    const insightGrid = document.createElement("div");
    insightGrid.className = "insight-grid";
    (state.campaignDetail.insights || []).forEach((insight) => {
      insightGrid.append(
        InsightDetailPanel({
          insight,
          onApply: () => applyInsight(insight),
          onInspect: () => inspectInsight(insight)
        })
      );
    });
    if (!(state.campaignDetail.insights || []).length) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "No detector findings.";
      insightsSection.append(empty);
    } else {
      insightsSection.append(insightGrid);
    }

    const breakdowns = state.campaignDetail.breakdowns || {};
    const currency = state.campaignDetail.account?.currencyCode || "INR";
    const tables = createSection("campaign-tables", "Campaign Breakdown Tables", "Keyword, search term, device, location and hour level views.");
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
        (breakdowns.keywords || []).slice(0, 15),
        currency
      ),
      createTableCard(
        "Search Terms",
        [
          { label: "Search Term", key: "search_term" },
          { label: "Spend", key: "spend", format: "currency" },
          { label: "Conversions", key: "conversions", format: "number", digits: 2 },
          { label: "CPA", key: "cpa", format: "currency" }
        ],
        (breakdowns.searchTerms || []).slice(0, 15),
        currency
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
        currency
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
        currency
      ),
      createTableCard(
        "Hours",
        [
          { label: "Hour", key: "hour_of_day" },
          { label: "Spend", key: "spend", format: "currency" },
          { label: "Conversions", key: "conversions", format: "number", digits: 2 },
          { label: "CPA", key: "cpa", format: "currency" }
        ],
        (breakdowns.hours || []).slice(0, 24),
        currency
      )
    );
    tables.append(grid);

    wrap.append(detail, insightsSection, tables);
    return wrap;
  }

  function createWasteView() {
    const wrap = document.createElement("div");
    wrap.className = "page-block";
    const section = createSection(
      "waste",
      "Waste Detection Engine",
      "Entity-level waste detection sorted by estimated wasted spend."
    );
    const detections = state.campaignDetail?.wasteDetections || state.overview?.wasteDetections || [];
    const currency = state.campaignDetail?.account?.currencyCode || state.overview?.summary?.currencyCode || "INR";

    section.append(
      createMetricCard(
        "Estimated Wasted Spend",
        formatCurrency(state.campaignDetail?.estimatedWastedSpend?.total ?? state.overview?.estimatedWastedSpend?.total, currency),
        `${state.filters.start} to ${state.filters.end}`
      )
    );

    section.append(
      createTableCard(
        "Waste Flags",
        [
          { label: "Entity", key: "entity_type" },
          { label: "Campaign", key: "campaign" },
          { label: "Item", key: "item_label" },
          { label: "Spend", key: "spend", format: "currency" },
          { label: "Conversions", key: "conversions", format: "number", digits: 2 },
          { label: "Estimated Waste", key: "estimated_wasted_spend", format: "currency" },
          { label: "Action", key: "recommended_action" },
          { label: "Priority", key: "priority_score", format: "number", digits: 0 },
          { label: "Rule", key: "rule_id" }
        ],
        detections.map((item) => ({
          ...item,
          item_label:
            item.keyword ||
            item.search_term ||
            item.device ||
            item.location ||
            (item.hour_of_day !== undefined ? `${String(item.hour_of_day).padStart(2, "0")}:00` : "-")
        })),
        currency
      )
    );

    wrap.append(section);
    return wrap;
  }

  function createRecommendationsView() {
    const wrap = document.createElement("div");
    wrap.className = "page-block";

    const section = createSection(
      "optimization",
      "Optimization Actions",
      "Grouped deterministic recommendations with calculated spend and CPA impact."
    );

    const groups = state.campaignDetail?.groupedRecommendations || state.overview?.optimizationGroups || {};
    const currency = state.campaignDetail?.account?.currencyCode || state.overview?.summary?.currencyCode || "INR";

    [
      ["criticalActions", "Critical Actions"],
      ["budgetOptimization", "Budget Optimization"],
      ["keywordOptimization", "Keyword Optimization"],
      ["targetingOptimization", "Targeting Optimization"],
      ["scalingOpportunities", "Scaling Opportunities"]
    ].forEach(([key, label]) => {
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
        items.forEach((item) => {
          stack.append(RecommendationCard({ recommendation: { ...item, currencyCode: currency } }));
        });
        block.append(stack);
      }
      section.append(block);
    });

    wrap.append(section);
    return wrap;
  }

  function createToolkitView() {
    const wrap = document.createElement("div");
    wrap.className = "page-block";

    const clientSection = createSection("toolkit-client", "Client Framework", "Reusable setup captured from your Google Ads master toolkit.");
    const clientGrid = document.createElement("div");
    clientGrid.className = "mini-summary-grid";
    clientGrid.append(
      createMetricCard("Client", state.clientInfo.client_name || "-", state.clientInfo.industry || "Industry not set"),
      createMetricCard("Manager", state.clientInfo.account_manager || "-", `Budget ${state.clientInfo.monthly_budget ? formatCurrency(state.clientInfo.monthly_budget, "INR") : "-"}`),
      createMetricCard("Objective", objectiveSheets.find((item) => item.key === state.filters.objective)?.title || "-", `Sheet ${state.overview?.objectiveProfile?.sheet || "-"}`),
      createMetricCard("Date", new Date().toISOString().slice(0, 10), "Toolkit baseline")
    );
    clientSection.append(clientGrid);

    const objectiveSection = createSection("toolkit-objectives", "Objective Sheets", "Switch objective to apply objective-specific optimization thresholds.");
    const objectiveGrid = document.createElement("div");
    objectiveGrid.className = "objective-grid";
    objectiveSheets.forEach((item) => {
      const card = document.createElement("article");
      card.className = `card objective-card ${state.filters.objective === item.key ? "objective-card-active" : ""}`;
      card.innerHTML = `
        <h4>${item.icon}</h4>
        <strong>${item.title}</strong>
        <p class="muted">${item.description}</p>
        <p class="small-note">Sheet: ${item.sheet}</p>
      `;
      card.addEventListener("click", async () => {
        state.filters = { ...state.filters, objective: item.key };
        await applyFilters();
      });
      objectiveGrid.append(card);
    });
    objectiveSection.append(objectiveGrid);

    const limitsSection = createSection("toolkit-limits", "Google Ads Limits Reference", "Operational guardrails for ad construction and hygiene checks.");
    limitsSection.append(
      createTableCard(
        "Quick Reference",
        [
          { label: "Element", key: "element" },
          { label: "Min", key: "min" },
          { label: "Recommended", key: "recommended" },
          { label: "Max", key: "max" },
          { label: "Character Limit", key: "character_limit" },
          { label: "Pro Tip", key: "pro_tip" }
        ],
        limitsReference
      )
    );

    wrap.append(clientSection, objectiveSection, limitsSection);
    return wrap;
  }

  function createReportsView() {
    const wrap = document.createElement("div");
    wrap.className = "page-block";
    const section = createSection(
      "reports",
      "Reports and QA",
      "Validate output quality and export client-ready reports."
    );

    const card = document.createElement("article");
    card.className = "card report-card";
    card.innerHTML = `
      <h4>Client PDF</h4>
      <p>Exports current objective, date range, spend, waste, prioritized actions, and executive summary narrative.</p>
      <a class="button button-primary" href="${insightsApi.getReportUrl(state.filters)}" target="_blank" rel="noreferrer">Download PDF</a>
    `;

    const qa = document.createElement("article");
    qa.className = "card";
    qa.innerHTML = `
      <h4>Output Validation Snapshot</h4>
      <p>Waste engine validations marked true: ${(state.campaignDetail?.wasteDetections || state.overview?.wasteDetections || []).filter((item) => item.rule_validated).length}</p>
      <p class="muted">AI usage: summary-only mode. Recommendation source: deterministic rules.</p>
      <pre class="json-preview">${JSON.stringify(state.recommendationDetail?.estimatedImpact || {}, null, 2)}</pre>
    `;

    section.append(card, qa);
    wrap.append(section);
    return wrap;
  }

  function renderActiveView(content) {
    if (state.activeView === "campaigns") {
      content.append(createCampaignsView());
      return;
    }

    if (state.activeView === "waste") {
      content.append(createWasteView());
      return;
    }

    if (state.activeView === "recommendations") {
      content.append(createRecommendationsView());
      return;
    }

    if (state.activeView === "toolkit") {
      content.append(createToolkitView());
      return;
    }

    if (state.activeView === "reports") {
      content.append(createReportsView());
      return;
    }

    content.append(createDashboardView());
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
        activeView: state.activeView,
        clientInfo: state.clientInfo,
        onClientInfoChange,
        onNavigate: (view) => {
          state.activeView = view;
          setViewHash(view);
          render();
        },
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
      renderActiveView(content);
    }

    shell.append(content);
    root.append(shell);
  }

  if (!hashHandlerAttached) {
    window.addEventListener("hashchange", () => {
      state.activeView = getViewFromHash();
      render();
    });
    hashHandlerAttached = true;
  }

  setViewHash(state.activeView);
  loadOverview();
  render();
}
