const summary = {
  spend: 18420.27,
  clicks: 12873,
  conversions: 498,
  ctr: 5.41,
  cpa: 36.99,
  roas: 4.28,
  conversionRate: 3.87,
  avgCpc: 1.43,
  impressionShare: 64.8,
  dateRange: "Mar 8, 2026 - Mar 14, 2026",
  compareLabel: "vs previous 7 days",
  refreshStatus: "Fresh as of Mar 14, 2026 12:10 IST"
};

const campaigns = [
  {
    id: "1001",
    name: "Search - Brand",
    status: "ENABLED",
    spend: 4220.44,
    clicks: 4850,
    conversions: 231,
    ctr: 11.8,
    cpa: 18.27,
    roas: 7.2,
    qualityScore: 8,
    impressionShare: 82.5,
    budget: 5200,
    budgetUsedPct: 81
  },
  {
    id: "1002",
    name: "Search - Non Brand",
    status: "ENABLED",
    spend: 7312.66,
    clicks: 3945,
    conversions: 148,
    ctr: 4.9,
    cpa: 49.41,
    roas: 2.9,
    qualityScore: 6,
    impressionShare: 54.1,
    budget: 7000,
    budgetUsedPct: 104
  },
  {
    id: "1003",
    name: "Performance Max",
    status: "ENABLED",
    spend: 5231.89,
    clicks: 2878,
    conversions: 119,
    ctr: 3.7,
    cpa: 43.97,
    roas: 4.6,
    qualityScore: 7,
    impressionShare: 63.4,
    budget: 5600,
    budgetUsedPct: 93
  },
  {
    id: "1004",
    name: "Display - Remarketing",
    status: "PAUSED",
    spend: 1655.28,
    clicks: 1200,
    conversions: 0,
    ctr: 1.2,
    cpa: null,
    roas: 0,
    qualityScore: 4,
    impressionShare: 41.8,
    budget: 2400,
    budgetUsedPct: 69
  }
];

const trends = [
  { date: "2026-03-08", spend: 2320, conversions: 58, clicks: 1743, cpa: 40 },
  { date: "2026-03-09", spend: 2484, conversions: 62, clicks: 1820, cpa: 40.06 },
  { date: "2026-03-10", spend: 2610, conversions: 68, clicks: 1911, cpa: 38.38 },
  { date: "2026-03-11", spend: 2505, conversions: 74, clicks: 1865, cpa: 33.85 },
  { date: "2026-03-12", spend: 2731, conversions: 82, clicks: 1984, cpa: 33.3 },
  { date: "2026-03-13", spend: 2852, conversions: 77, clicks: 2051, cpa: 37.04 },
  { date: "2026-03-14", spend: 2918, conversions: 77, clicks: 1499, cpa: 37.9 }
];

const keywordPerformance = [
  {
    keyword: "google ads agency",
    campaign: "Search - Non Brand",
    matchType: "Phrase",
    spend: 1410.22,
    clicks: 702,
    conversions: 36,
    ctr: 5.8,
    conversionRate: 5.13,
    qualityScore: 7,
    status: "Top performer"
  },
  {
    keyword: "ppc audit",
    campaign: "Search - Non Brand",
    matchType: "Exact",
    spend: 680.19,
    clicks: 292,
    conversions: 21,
    ctr: 6.1,
    conversionRate: 7.19,
    qualityScore: 8,
    status: "High intent"
  },
  {
    keyword: "display marketing tips",
    campaign: "Display - Remarketing",
    matchType: "Broad",
    spend: 522.91,
    clicks: 348,
    conversions: 0,
    ctr: 0.8,
    conversionRate: 0,
    qualityScore: 3,
    status: "Wasted spend"
  },
  {
    keyword: "cheap ad tools",
    campaign: "Search - Non Brand",
    matchType: "Broad",
    spend: 911.55,
    clicks: 610,
    conversions: 2,
    ctr: 2.2,
    conversionRate: 0.33,
    qualityScore: 4,
    status: "Needs review"
  }
];

const adPerformance = [
  {
    adName: "Brand Headline A",
    campaign: "Search - Brand",
    ctr: 13.4,
    conversions: 102,
    roas: 8.1,
    status: "Winning copy"
  },
  {
    adName: "Free Audit CTA",
    campaign: "Search - Non Brand",
    ctr: 5.1,
    conversions: 41,
    roas: 3.4,
    status: "Stable"
  },
  {
    adName: "Brochure Download Banner",
    campaign: "Display - Remarketing",
    ctr: 0.7,
    conversions: 0,
    roas: 0,
    status: "Replace creative"
  }
];

const segments = {
  devices: [
    { name: "Mobile", spend: 8450.31, conversions: 174, ctr: 6.2, conversionRate: 2.8 },
    { name: "Desktop", spend: 6911.04, conversions: 254, ctr: 4.9, conversionRate: 5.4 },
    { name: "Tablet", spend: 3058.92, conversions: 70, ctr: 3.6, conversionRate: 2.3 }
  ],
  geographies: [
    { name: "California", spend: 4820.66, conversions: 168, conversionRate: 4.9 },
    { name: "Texas", spend: 3351.22, conversions: 102, conversionRate: 3.6 },
    { name: "New York", spend: 2978.44, conversions: 94, conversionRate: 4.2 },
    { name: "Florida", spend: 2100.7, conversions: 31, conversionRate: 1.4 }
  ],
  hours: [
    { label: "06:00-10:00", conversions: 61 },
    { label: "10:00-14:00", conversions: 152 },
    { label: "14:00-18:00", conversions: 129 },
    { label: "18:00-22:00", conversions: 102 },
    { label: "22:00-06:00", conversions: 54 }
  ]
};

const qualityScoreReport = [
  {
    entity: "Search - Brand / Core terms",
    qualityScore: 8,
    expectedCtr: "Above average",
    adRelevance: "Average",
    landingPageExperience: "Above average"
  },
  {
    entity: "Search - Non Brand / Audit terms",
    qualityScore: 6,
    expectedCtr: "Average",
    adRelevance: "Average",
    landingPageExperience: "Below average"
  },
  {
    entity: "Display - Remarketing / Awareness",
    qualityScore: 4,
    expectedCtr: "Below average",
    adRelevance: "Below average",
    landingPageExperience: "Average"
  }
];

const budgetPacing = [
  { campaign: "Search - Brand", budget: 5200, spend: 4220.44, variance: -979.56, pacingStatus: "On pace" },
  { campaign: "Search - Non Brand", budget: 7000, spend: 7312.66, variance: 312.66, pacingStatus: "Overspending" },
  { campaign: "Performance Max", budget: 5600, spend: 5231.89, variance: -368.11, pacingStatus: "On pace" },
  { campaign: "Display - Remarketing", budget: 2400, spend: 1655.28, variance: -744.72, pacingStatus: "Underspending" }
];

const reports = [
  {
    report: "Weekly executive summary",
    format: "Email + PDF",
    nextRun: "Mar 17, 2026 09:00 IST",
    audience: "Performance team",
    status: "Scheduled"
  },
  {
    report: "Monthly client report",
    format: "White-label PDF",
    nextRun: "Apr 1, 2026 08:30 IST",
    audience: "Client stakeholders",
    status: "Scheduled"
  }
];

const exportsConfig = [
  {
    id: "campaigns-csv",
    label: "Export campaign CSV",
    endpoint: "/api/exports/campaigns.csv",
    type: "csv"
  },
  {
    id: "dashboard-json",
    label: "Export dashboard JSON",
    endpoint: "/api/exports/dashboard.json",
    type: "json"
  }
];

const recommendations = [
  {
    id: "rec-1",
    source: "Google",
    title: "Raise budget on Search - Brand",
    detail: "Budget-limited campaign with strong ROAS and high impression share retention.",
    impact: "Estimated +38 clicks and +11 conversions per week",
    priority: "high"
  },
  {
    id: "rec-2",
    source: "Rules",
    title: "Pause zero-conversion display placements",
    detail: "Display - Remarketing is generating spend without assisted or last-click conversions.",
    impact: "Reduce wasted spend by roughly $500 per week",
    priority: "high"
  },
  {
    id: "rec-3",
    source: "AI",
    title: "Rewrite low-CTR non-brand ad copy",
    detail: "Non-brand CTR is lagging despite competitive impression coverage.",
    impact: "Likely CTR lift on Search - Non Brand and lower CPC pressure",
    priority: "medium"
  }
];

const alerts = [
  {
    id: "alert-1",
    severity: "high",
    category: "Wasted spend",
    message: "Display - Remarketing spent $1,655.28 with 0 conversions in the selected period."
  },
  {
    id: "alert-2",
    severity: "medium",
    category: "CPA drift",
    message: "Search - Non Brand CPA is 33.6% above target."
  },
  {
    id: "alert-3",
    severity: "medium",
    category: "Geo efficiency",
    message: "Florida conversion rate is 1.4%, materially below account average."
  }
];

module.exports = {
  summary,
  campaigns,
  trends,
  keywordPerformance,
  adPerformance,
  segments,
  qualityScoreReport,
  budgetPacing,
  reports,
  exportsConfig,
  recommendations,
  alerts
};
