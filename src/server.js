const app = require("./app");
const { port } = require("./config/env");

app.listen(port, () => {
  console.log(`Google Ads dashboard listening on http://localhost:${port}`);
});
