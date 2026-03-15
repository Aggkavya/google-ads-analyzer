const express = require("express");
const path = require("path");
const insightsRoutes = require("./routes/insights.routes");
const { port } = require("./config/env");
const { register } = require("./services/monitoring.service");

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use((req, _res, next) => {
  req.user = {
    id: req.header("x-user-id") || "anonymous",
    role: req.header("x-user-role") || "viewer"
  };
  next();
});

app.use("/api/insights", insightsRoutes);
app.get("/api/metrics", async (_req, res) => {
  res.set("Content-Type", register.contentType);
  res.end(await register.metrics());
});

app.use(express.static(path.resolve(process.cwd(), "client")));

app.get("*", (_req, res) => {
  res.sendFile(path.resolve(process.cwd(), "client/index.html"));
});

app.use((error, _req, res, _next) => {
  res.status(error.statusCode || 500).json({
    error: error.code || "internal_server_error",
    message: error.message
  });
});

if (require.main === module) {
  app.listen(port, () => {
    console.log(`Insights server listening on http://localhost:${port}`);
  });
}

module.exports = app;
