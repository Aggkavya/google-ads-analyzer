const PDFDocument = require("pdfkit");
const dashboardService = require("./dashboardService");
const insightService = require("./insightService");

function formatCurrency(value, currencyCode) {
  if (value === null || value === undefined) {
    return "-";
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currencyCode,
    maximumFractionDigits: 0
  }).format(value);
}

function formatNumber(value) {
  if (value === null || value === undefined) {
    return "-";
  }

  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 2
  }).format(value);
}

function formatPercent(value) {
  if (value === null || value === undefined) {
    return "-";
  }

  return `${Number(value).toFixed(2)}%`;
}

function formatMultiplier(value) {
  if (value === null || value === undefined) {
    return "-";
  }

  return `${Number(value).toFixed(2)}x`;
}

class ReportService {
  writeSectionTitle(doc, title) {
    doc.moveDown(0.6);
    doc.font("Helvetica-Bold").fontSize(14).fillColor("#151a16").text(title);
    doc.moveDown(0.3);
  }

  writeBulletList(doc, items) {
    items.forEach((item) => {
      doc.font("Helvetica").fontSize(10).fillColor("#2f3a31").text(`• ${item}`, {
        paragraphGap: 6
      });
    });
  }

  writeMetricGrid(doc, metrics) {
    metrics.forEach((metric) => {
      doc.font("Helvetica-Bold").fontSize(11).fillColor("#151a16").text(metric.label);
      doc.font("Helvetica").fontSize(10).fillColor("#2f3a31").text(metric.value, {
        paragraphGap: 8
      });
    });
  }

  writeFindings(doc, findings, currencyCode) {
    if (!findings.length) {
      doc.font("Helvetica").fontSize(10).fillColor("#667063").text("No material issues detected in this section.");
      return;
    }

    findings.forEach((finding) => {
      doc.font("Helvetica-Bold").fontSize(11).fillColor("#151a16").text(finding.name);
      doc.font("Helvetica").fontSize(10).fillColor("#2f3a31").text(finding.detail);
      const line = [
        finding.spend !== null && finding.spend !== undefined ? `Spend ${formatCurrency(finding.spend, currencyCode)}` : null,
        finding.conversions !== null && finding.conversions !== undefined ? `Conversions ${formatNumber(finding.conversions)}` : null,
        finding.cpa !== null && finding.cpa !== undefined ? `CPA ${formatCurrency(finding.cpa, currencyCode)}` : null,
        finding.roas !== null && finding.roas !== undefined ? `ROAS ${formatMultiplier(finding.roas)}` : null
      ]
        .filter(Boolean)
        .join(" • ");

      if (line) {
        doc.font("Helvetica").fontSize(9).fillColor("#667063").text(line);
      }

      doc.moveDown(0.5);
    });
  }

  async buildClientReportBuffer() {
    const [dashboard, insights] = await Promise.all([
      dashboardService.getDashboardSnapshot(),
      insightService.getInsights()
    ]);

    const { summary } = dashboard;
    const currencyCode = summary.currencyCode;
    const doc = new PDFDocument({
      size: "A4",
      margin: 48
    });

    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));

    doc.rect(0, 0, doc.page.width, 110).fill("#f3f6f2");
    doc.fillColor("#2e5b4d").font("Helvetica-Bold").fontSize(22).text("Google Ads Performance Report", 48, 34);
    doc.fillColor("#151a16").font("Helvetica").fontSize(11).text(summary.accountName, 48, 66);
    doc.fillColor("#667063").text(summary.dateRange, 48, 82);
    doc.moveDown(4);

    this.writeSectionTitle(doc, "Executive Summary");
    this.writeBulletList(doc, insights.executiveSummary);

    this.writeSectionTitle(doc, "Core KPIs");
    this.writeMetricGrid(doc, [
      { label: "Total Spend", value: formatCurrency(summary.spend, currencyCode) },
      { label: "Clicks", value: formatNumber(summary.clicks) },
      { label: "Conversions", value: formatNumber(summary.conversions) },
      { label: "CTR", value: formatPercent(summary.ctr) },
      { label: "CPA", value: formatCurrency(summary.cpa, currencyCode) },
      { label: "ROAS", value: formatMultiplier(summary.roas) }
    ]);

    this.writeSectionTitle(doc, "Top Performing Campaigns");
    this.writeFindings(doc, insights.topPerformers, currencyCode);

    this.writeSectionTitle(doc, "Primary Performance Risks");
    this.writeFindings(doc, insights.underperformingCampaigns, currencyCode);

    this.writeSectionTitle(doc, "Keyword and Geo Waste");
    this.writeFindings(doc, [...insights.underperformingKeywords, ...insights.geoIssues].slice(0, 6), currencyCode);

    this.writeSectionTitle(doc, "Recommended Next Actions");
    const actionItems = [
      ...insights.opportunities.map((item) => `${item.name}: ${item.detail}`),
      ...insights.aiRecommendations.map((item) => `${item.title}: ${item.detail}`)
    ].slice(0, 6);
    this.writeBulletList(doc, actionItems.length ? actionItems : ["No additional action items available."]);

    doc.end();

    return new Promise((resolve) => {
      doc.on("end", () => resolve(Buffer.concat(chunks)));
    });
  }
}

module.exports = new ReportService();
