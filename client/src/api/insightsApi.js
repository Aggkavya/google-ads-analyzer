async function request(path, options = {}) {
  const response = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      "x-user-role": localStorage.getItem("userRole") || "admin",
      "x-user-id": localStorage.getItem("userId") || "local-user"
    },
    ...options
  });

  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json")
    ? await response.json().catch(() => ({}))
    : await response.text();

  if (!response.ok) {
    throw new Error(payload.message || `Request failed for ${path}`);
  }

  return payload;
}

function toQuery(params) {
  const search = new URLSearchParams();
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, value);
    }
  });
  return search.toString();
}

export const insightsApi = {
  getOverview(params) {
    return request(`/api/insights/overview?${toQuery(params)}`);
  },
  getCampaignInsights(campaignId, params) {
    return request(`/api/insights/campaign/${campaignId}?${toQuery(params)}`);
  },
  generateInsights(params, overrides = {}) {
    return request(`/api/insights/generate?${toQuery(params)}`, {
      method: "POST",
      body: JSON.stringify(overrides)
    });
  },
  getRecommendationDetails(insightId) {
    return request(`/api/insights/recommendations/${insightId}`);
  },
  applyAction(payload) {
    return request("/api/insights/apply", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },
  getReportUrl(params) {
    return `/api/insights/report?${toQuery(params)}`;
  }
};
