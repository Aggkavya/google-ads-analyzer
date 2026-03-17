export function FiltersBar({ filters, onChange, onApplyFilters, onGenerate, onResetWindow, reportUrl, overview, campaignDetail }) {
  const wrapper = document.createElement("aside");
  wrapper.className = "control-sidebar";

  const accountName = overview?.account?.accountName || "Insights Console";
  const customerId = overview?.customerId || filters.customerId || "Not set";
  const aiSummary = campaignDetail?.ai?.summary || overview?.ai?.summary || "AI status will appear after insights load.";

  wrapper.innerHTML = `
    <section class="sidebar-section brand-section">
      <span class="eyebrow">Marketing Intelligence</span>
      <h1>${accountName}</h1>
      <p class="muted">Customer ID ${customerId}</p>
      <div class="badge-row">
        <span class="badge">Live Google Ads</span>
        <span class="badge ${campaignDetail?.ai?.enabled ? "badge-good" : "badge-warning"}">${campaignDetail?.ai?.enabled ? "AI Enabled" : "AI Fallback"}</span>
      </div>
    </section>

    <section class="sidebar-section">
      <div class="sidebar-title-row">
        <h3>Navigate</h3>
      </div>
      <div class="sidebar-link-group">
        <a class="button button-ghost" href="#summary">Overview</a>
        <a class="button button-ghost" href="#campaigns">Campaigns</a>
        <a class="button button-ghost" href="#insights">Insights</a>
        <a class="button button-ghost" href="#recommendations">Recommendations</a>
        <a class="button button-ghost" href="#ai-engine">AI Engine</a>
        <a class="button button-ghost" href="#reports">Reports</a>
      </div>
    </section>

    <section class="sidebar-section">
      <div class="sidebar-title-row">
        <h3>Controls</h3>
      </div>
      <label>
        <span>Customer ID</span>
        <input type="text" name="customerId" value="${filters.customerId || ""}" />
      </label>
      <label>
        <span>Start</span>
        <input type="date" name="start" value="${filters.start || ""}" />
      </label>
      <label>
        <span>End</span>
        <input type="date" name="end" value="${filters.end || ""}" />
      </label>
      <label>
        <span>Granularity</span>
        <select name="granularity">
          <option value="campaign" ${filters.granularity === "campaign" ? "selected" : ""}>Campaign</option>
          <option value="ad" ${filters.granularity === "ad" ? "selected" : ""}>Ad</option>
          <option value="keyword" ${filters.granularity === "keyword" ? "selected" : ""}>Keyword</option>
        </select>
      </label>
      <div class="sidebar-action-group">
        <button class="button" type="button" data-action="apply">Apply Filters</button>
        <button class="button button-primary" type="button" data-action="generate">Generate Optimization</button>
        <button class="button" type="button" data-action="reset">Last 28 Days</button>
        <a class="button" href="${reportUrl}" target="_blank" rel="noreferrer">Client PDF</a>
      </div>
    </section>

    <section class="sidebar-section">
      <div class="sidebar-title-row">
        <h3>AI Review</h3>
      </div>
      <p class="muted">${aiSummary}</p>
      <p class="small-note">AI is restricted to summarizing already-validated actions. All optimization recommendations come from deterministic rules and campaign calculations.</p>
    </section>
  `;

  wrapper.querySelectorAll("input, select").forEach((input) => {
    input.addEventListener("change", (event) => {
      onChange({
        ...filters,
        [event.target.name]: event.target.value
      });
    });
  });

  wrapper.querySelector('[data-action="apply"]').addEventListener("click", onApplyFilters);
  wrapper.querySelector('[data-action="generate"]').addEventListener("click", onGenerate);
  wrapper.querySelector('[data-action="reset"]').addEventListener("click", onResetWindow);

  return wrapper;
}
