const PDFDocument = require("pdfkit");
function formatCurrency(value, currency = "INR") {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0
  }).format(Number(value || 0));
}

function formatPercent(value) {
  return `${(Number(value || 0) * 100).toFixed(2)}%`;
}

class ReportService {
  async buildClientPdf({ overview, campaignDetail }) {
    const doc = new PDFDocument({ size: "A4", margin: 48 });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));

    doc.rect(0, 0, doc.page.width, 120).fill("#f5f6f1");
    doc.fillColor("#1f2a1f").font("Helvetica-Bold").fontSize(22).text("Client Ads Performance Report", 48, 34);
    doc.font("Helvetica").fontSize(11).fillColor("#526052").text(`Customer ${overview.customerId}`, 48, 68);
    doc.text(`Date range ${overview.startDate} to ${overview.endDate}`, 48, 84);
    if (overview.objectiveProfile?.label) {
      doc.text(`Objective ${overview.objectiveProfile.label} (${overview.objectiveProfile.sheet})`, 48, 100);
    }
    doc.moveDown(4);

    doc.font("Helvetica-Bold").fontSize(14).fillColor("#1f2a1f").text("Performance Snapshot");
    doc.moveDown(0.4);
    doc.font("Helvetica").fontSize(10).text(`Spend: ${formatCurrency(overview.summary.totalSpend, overview.summary.currencyCode)}`);
    doc.text(`Conversions: ${Number(overview.summary.totalConversions || 0).toFixed(2)}`);
    doc.text(`Average CTR: ${formatPercent(overview.summary.avgCtr)}`);
    doc.text(`Average CPA: ${formatCurrency(overview.summary.avgCpa, overview.summary.currencyCode)}`);
    doc.text(`Estimated Wasted Spend: ${formatCurrency(overview.estimatedWastedSpend?.total, overview.summary.currencyCode)}`);
    doc.moveDown(0.8);

    doc.font("Helvetica-Bold").fontSize(14).text("Critical Insights");
    overview.recentInsights.slice(0, 6).forEach((insight) => {
      doc.moveDown(0.4);
      doc.font("Helvetica-Bold").fontSize(11).text(`${insight.insight_type} (Severity ${insight.severity})`);
      doc.font("Helvetica").fontSize(10).text(insight.reason);
    });

    doc.addPage();
    doc.font("Helvetica-Bold").fontSize(14).text("Campaign Detail");
    doc.moveDown(0.4);
    doc.font("Helvetica").fontSize(10).text(`Campaign ${campaignDetail.campaignId}`);
    doc.text(`Spend: ${formatCurrency(campaignDetail.metrics.totalSpend, overview.summary.currencyCode)}`);
    doc.text(`Conversions: ${Number(campaignDetail.metrics.totalConversions || 0).toFixed(2)}`);
    doc.text(`CTR: ${formatPercent(campaignDetail.metrics.ctr)}`);
    doc.text(`CPA: ${formatCurrency(campaignDetail.metrics.cpa, overview.summary.currencyCode)}`);
    doc.text(`Estimated Wasted Spend: ${formatCurrency(campaignDetail.estimatedWastedSpend?.total, overview.summary.currencyCode)}`);

    doc.moveDown(0.8);
    doc.font("Helvetica-Bold").fontSize(14).text("Recommended Actions");
    const recommendationLines = campaignDetail.recommendations.slice(0, 5).map((item) => `${item.action} — ${item.reason}`);
    recommendationLines.forEach((line) => {
      doc.font("Helvetica").fontSize(10).text(`• ${line}`);
      doc.moveDown(0.4);
    });

    if (campaignDetail.aiNarrative) {
      doc.moveDown(0.4);
      doc.font("Helvetica-Bold").fontSize(12).text("Executive Narrative");
      doc.font("Helvetica").fontSize(10).text(campaignDetail.aiNarrative);
    }

    doc.end();
    return new Promise((resolve) => {
      doc.on("end", () => resolve(Buffer.concat(chunks)));
    });
  }
}

module.exports = new ReportService();
