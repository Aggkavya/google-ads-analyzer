export function InsightsSummaryCard({ label, value, meta }) {
  const node = document.createElement("article");
  node.className = "summary-card";
  node.innerHTML = `
    <span class="summary-label">${label}</span>
    <strong class="summary-value">${value}</strong>
    <span class="summary-meta">${meta || ""}</span>
  `;
  return node;
}
