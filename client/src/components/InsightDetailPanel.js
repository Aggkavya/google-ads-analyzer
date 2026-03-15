import { ActionApplyButton } from "./ActionApplyButton.js";

function humanize(value) {
  return String(value || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function InsightDetailPanel({ insight, onApply, onInspect }) {
  const card = document.createElement("article");
  card.className = "card insight-card";

  const metrics = insight.metric_snapshot || {};
  const candidateActions = Array.isArray(insight.recommended_action) ? insight.recommended_action : [];

  card.innerHTML = `
    <div class="card-head">
      <div>
        <h4>${humanize(insight.insight_type)}</h4>
        <p class="muted">Severity ${insight.severity}</p>
      </div>
      <span class="badge badge-${insight.severity >= 4 ? "critical" : "warning"}">${insight.severity >= 4 ? "Critical" : "Attention"}</span>
    </div>
    <p>${insight.reason}</p>
    <div class="snapshot-grid">
      ${Object.entries(metrics)
        .slice(0, 6)
        .map(([key, value]) => `<div><span class="muted">${humanize(key)}</span><strong>${typeof value === "number" ? value.toFixed(2) : value}</strong></div>`)
        .join("")}
    </div>
    ${candidateActions.length ? `
      <div class="candidate-actions">
        ${candidateActions.map((action) => `<span class="micro-chip">${humanize(action.type || action.action)}</span>`).join("")}
      </div>
    ` : ""}
    <div class="action-row"></div>
  `;

  const actionRow = card.querySelector(".action-row");
  const explainButton = document.createElement("button");
  explainButton.className = "button";
  explainButton.type = "button";
  explainButton.textContent = "Open AI Review";
  explainButton.addEventListener("click", onInspect);
  actionRow.append(explainButton);

  actionRow.append(
    ActionApplyButton({
      onApply,
      label: "Apply"
    })
  );

  const ignoreButton = document.createElement("button");
  ignoreButton.className = "button";
  ignoreButton.type = "button";
  ignoreButton.textContent = "Ignore";
  ignoreButton.addEventListener("click", () => {
    card.classList.add("card-muted");
  });
  actionRow.append(ignoreButton);

  return card;
}
