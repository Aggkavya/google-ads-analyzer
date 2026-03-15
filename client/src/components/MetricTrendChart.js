export function MetricTrendChart({ series, metricKey, label }) {
  const wrapper = document.createElement("article");
  wrapper.className = "card trend-card";

  if (!series.length) {
    wrapper.innerHTML = `<h4>${label}</h4><p class="muted">No data available.</p>`;
    return wrapper;
  }

  const values = series.map((item) => Number(item[metricKey] || 0));
  const max = Math.max(...values, 1);
  const points = values
    .map((value, index) => {
      const x = (index / Math.max(values.length - 1, 1)) * 280;
      const y = 80 - (value / max) * 70;
      return `${x},${y}`;
    })
    .join(" ");

  wrapper.innerHTML = `
    <h4>${label}</h4>
    <svg viewBox="0 0 280 90" class="trend-svg" aria-label="${label}">
      <polyline fill="none" stroke="#2e5b4d" stroke-width="3" points="${points}" />
    </svg>
    <div class="trend-axis">
      ${series
        .map((item) => `<span>${item.date || `${item.hour}:00`}</span>`)
        .join("")}
    </div>
  `;
  return wrapper;
}
