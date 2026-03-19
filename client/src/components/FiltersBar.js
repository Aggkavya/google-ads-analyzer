import { objectiveSheets, pageTabs } from "../data/toolkitData.js";

export function FiltersBar({
  filters,
  onChange,
  onApplyFilters,
  onGenerate,
  onResetWindow,
  reportUrl,
  overview,
  activeView,
  onNavigate,
  clientInfo,
  onClientInfoChange
}) {
  const wrapper = document.createElement("aside");
  wrapper.className = "control-sidebar";

  const accountName = overview?.account?.accountName || "Insights Console";
  const customerId = overview?.customerId || filters.customerId || "Not set";
  const objectiveName = objectiveSheets.find((item) => item.key === filters.objective)?.title || "Objective";

  wrapper.innerHTML = `
    <section class="sidebar-section brand-section">
      <span class="eyebrow">Google Ads Toolkit</span>
      <h1>${accountName}</h1>
      <p class="muted">Customer ID ${customerId}</p>
      <div class="badge-row">
        <span class="badge">Objective: ${objectiveName}</span>
        <span class="badge">${overview?.ai?.recommendationSource === "rules_only" ? "Rules Engine" : "Hybrid"}</span>
      </div>
    </section>

    <section class="sidebar-section">
      <div class="sidebar-title-row">
        <h3>Pages</h3>
      </div>
      <div class="sidebar-link-group">
        ${pageTabs
          .map(
            (item) =>
              `<button class="button button-ghost ${activeView === item.key ? "button-active" : ""}" type="button" data-nav="${item.key}">${item.label}</button>`
          )
          .join("")}
      </div>
    </section>

    <section class="sidebar-section">
      <div class="sidebar-title-row">
        <h3>Filters</h3>
      </div>
      <label>
        <span>Customer ID</span>
        <input type="text" name="customerId" value="${filters.customerId || ""}" />
      </label>
      <label>
        <span>Objective</span>
        <select name="objective">
          ${objectiveSheets
            .map((item) => `<option value="${item.key}" ${filters.objective === item.key ? "selected" : ""}>${item.title}</option>`)
            .join("")}
        </select>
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
        <button class="button button-primary" type="button" data-action="generate">Generate</button>
        <button class="button" type="button" data-action="reset">Last 30 Days</button>
        <a class="button" href="${reportUrl}" target="_blank" rel="noreferrer">PDF</a>
      </div>
    </section>

    <section class="sidebar-section">
      <div class="sidebar-title-row">
        <h3>Client Info</h3>
      </div>
      <label>
        <span>Client Name</span>
        <input type="text" name="client_name" value="${clientInfo.client_name || ""}" data-client />
      </label>
      <label>
        <span>Industry</span>
        <input type="text" name="industry" value="${clientInfo.industry || ""}" data-client />
      </label>
      <label>
        <span>Account Manager</span>
        <input type="text" name="account_manager" value="${clientInfo.account_manager || ""}" data-client />
      </label>
      <label>
        <span>Monthly Budget (INR)</span>
        <input type="number" name="monthly_budget" value="${clientInfo.monthly_budget || ""}" data-client />
      </label>
    </section>
  `;

  wrapper.querySelectorAll("[data-nav]").forEach((button) => {
    button.addEventListener("click", () => {
      onNavigate(button.getAttribute("data-nav"));
    });
  });

  wrapper.querySelectorAll("input[name='customerId'],input[name='start'],input[name='end'],select[name='granularity'],select[name='objective']").forEach((input) => {
    input.addEventListener("change", (event) => {
      onChange({
        ...filters,
        [event.target.name]: event.target.value
      });
    });
  });

  wrapper.querySelectorAll("[data-client]").forEach((input) => {
    input.addEventListener("change", (event) => {
      onClientInfoChange({
        ...clientInfo,
        [event.target.name]: event.target.value
      });
    });
  });

  wrapper.querySelector('[data-action="apply"]').addEventListener("click", onApplyFilters);
  wrapper.querySelector('[data-action="generate"]').addEventListener("click", onGenerate);
  wrapper.querySelector('[data-action="reset"]').addEventListener("click", onResetWindow);

  return wrapper;
}
