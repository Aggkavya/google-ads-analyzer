const test = require("node:test");
const assert = require("node:assert/strict");

const recommendationsService = require("../services/recommendations.service");

test("applyAction rejects non-admin users", async () => {
  await assert.rejects(
    () =>
      recommendationsService.applyAction({
        insightId: 1,
        action: { action: "pause_entity" },
        user: { id: "viewer-1", role: "viewer" }
      }),
    /Admin role required/
  );
});
