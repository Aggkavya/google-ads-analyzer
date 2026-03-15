function valueLine(label, value) {
  return value !== undefined && value !== null && value !== ""
    ? `<div class="inline-stat"><span>${label}</span><strong>${value}</strong></div>`
    : "";
}

export function RecommendationCard({ recommendation }) {
  const card = document.createElement("article");
  card.className = "card recommendation-card";

  const keywordRows = (recommendation.review_keywords || [])
    .map((item) => `<li>${item.keyword}: spend ${item.spend}, conversions ${item.conversions}, CPA ${item.cpa}</li>`)
    .join("");

  card.innerHTML = `
    <div class="card-head">
      <div>
        <h4>${recommendation.type || "Recommendation"}</h4>
        <p class="muted">${recommendation.campaign || recommendation.source_campaign || ""}</p>
      </div>
      <span class="badge badge-${recommendation.priority === "Critical" ? "critical" : recommendation.priority === "High" ? "warning" : "good"}">${recommendation.priority || "Action"}</span>
    </div>
    <p>${recommendation.action || recommendation.text || ""}</p>
    <p class="recommendation-validation"><strong>Reason:</strong> ${recommendation.reason || ""}</p>
    <div class="snapshot-grid">
      ${valueLine("Spend", recommendation.spend || recommendation.recommended_budget_shift)}
      ${valueLine("Impact Score", recommendation.impact_score)}
      ${valueLine("Current CPA", recommendation.current_cpa || recommendation.device_cpa || recommendation.location_cpa)}
      ${valueLine("Target CPA", recommendation.target_cpa || recommendation.campaign_cpa)}
    </div>
    ${keywordRows ? `<div class="copy-preview"><span class="muted">Keywords to review</span><ul class="stack-list">${keywordRows}</ul></div>` : ""}
  `;

  return card;
}
