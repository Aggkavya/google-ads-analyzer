const express = require("express");
const path = require("path");
const apiRouter = require("./routes/api");

const app = express();

app.use(express.json());
app.use("/api", apiRouter);
app.use(express.static(path.resolve(process.cwd(), "public")));

app.use((err, _req, res, _next) => {
  res.status(500).json({
    error: "internal_server_error",
    message: err.message
  });
});

module.exports = app;
