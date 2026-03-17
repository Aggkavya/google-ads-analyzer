function round(value, digits = 0) {
  const factor = 10 ** digits;
  return Math.round(Number(value || 0) * factor) / factor;
}

function formatNumber(value) {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: value >= 100 ? 0 : 2
  }).format(Number(value || 0));
}

function buildAreaPath(points) {
  if (!points.length) {
    return "";
  }

  const first = points[0];
  const last = points[points.length - 1];
  return `M ${first.x} 104 L ${first.x} ${first.y} ${points.map((point) => `L ${point.x} ${point.y}`).join(" ")} L ${last.x} 104 Z`;
}

function buildLinePath(points) {
  if (!points.length) {
    return "";
  }

  return `M ${points.map((point, index) => `${index === 0 ? "" : "L "} ${point.x} ${point.y}`).join(" ").trim()}`;
}

function buildTicks(series) {
  if (series.length <= 1) {
    return series.map((item) => item.date || `${String(item.hour).padStart(2, "0")}:00`);
  }

  const desired = Math.min(4, series.length);
  const step = Math.max(Math.floor((series.length - 1) / Math.max(desired - 1, 1)), 1);
  const labels = [];

  for (let index = 0; index < series.length; index += step) {
    const item = series[index];
    labels.push(item.date || `${String(item.hour).padStart(2, "0")}:00`);
  }

  const lastLabel = series[series.length - 1].date || `${String(series[series.length - 1].hour).padStart(2, "0")}:00`;
  if (labels[labels.length - 1] !== lastLabel) {
    labels.push(lastLabel);
  }

  return labels.slice(0, 5);
}

function buildDelta(values) {
  if (values.length < 2) {
    return { text: "No prior period", tone: "neutral" };
  }

  const first = Number(values[0] || 0);
  const last = Number(values[values.length - 1] || 0);
  const delta = last - first;
  const ratio = first ? delta / first : 0;

  if (!delta) {
    return { text: "Flat vs start", tone: "neutral" };
  }

  return {
    text: `${delta > 0 ? "+" : ""}${round(ratio * 100, 1)}% vs start`,
    tone: delta > 0 ? "up" : "down"
  };
}

export function MetricTrendChart({ series, metricKey, label }) {
  const wrapper = document.createElement("article");
  wrapper.className = "card trend-card";

  if (!series.length) {
    wrapper.innerHTML = `<h4>${label}</h4><p class="muted">No data available.</p>`;
    return wrapper;
  }

  const values = series.map((item) => Number(item[metricKey] || 0));
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = Math.max(max - min, 1);
  const width = 320;
  const height = 104;

  const points = values.map((value, index) => {
    const x = (index / Math.max(values.length - 1, 1)) * width;
    const y = height - 12 - ((value - min) / range) * 72;
    return { x: round(x, 2), y: round(y, 2), value };
  });

  const currentValue = values[values.length - 1];
  const averageValue = values.reduce((sum, value) => sum + value, 0) / Math.max(values.length, 1);
  const delta = buildDelta(values);
  const tickLabels = buildTicks(series);

  wrapper.innerHTML = `
    <div class="trend-header">
      <div>
        <h4>${label}</h4>
        <p class="trend-primary">${formatNumber(currentValue)}</p>
      </div>
      <div class="trend-meta">
        <span class="trend-delta trend-delta-${delta.tone}">${delta.text}</span>
        <span class="muted">Avg ${formatNumber(averageValue)}</span>
      </div>
    </div>
    <svg viewBox="0 0 320 116" class="trend-svg" aria-label="${label}">
      <defs>
        <linearGradient id="trend-fill-${metricKey}" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stop-color="rgba(29, 90, 69, 0.22)"></stop>
          <stop offset="100%" stop-color="rgba(29, 90, 69, 0.02)"></stop>
        </linearGradient>
      </defs>
      <line x1="0" y1="92" x2="320" y2="92" class="trend-gridline"></line>
      <line x1="0" y1="56" x2="320" y2="56" class="trend-gridline trend-gridline-faint"></line>
      <path d="${buildAreaPath(points)}" fill="url(#trend-fill-${metricKey})"></path>
      <path d="${buildLinePath(points)}" fill="none" stroke="#1d5a45" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"></path>
      <circle cx="${points[points.length - 1].x}" cy="${points[points.length - 1].y}" r="4.5" fill="#1d5a45"></circle>
    </svg>
    <div class="trend-axis">
      ${tickLabels.map((item) => `<span>${item}</span>`).join("")}
    </div>
  `;

  return wrapper;
}
