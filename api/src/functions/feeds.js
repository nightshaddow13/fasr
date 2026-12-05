"use strict";
const { app } = require("@azure/functions");
const { createFeeds } = require("../lib/feeds");
const { createLightning } = require("../lib/lightning");

const feeds = createFeeds();
const lightning = createLightning();

// GET /api/events      anyone: Flaming Arrow events from the council and Heartland feeds
app.http("events", {
  methods: ["GET"],
  authLevel: "anonymous",
  route: "events",
  handler: async () => ({ headers: { "Cache-Control": "public, max-age=300" }, jsonBody: await feeds() }),
});

// GET /api/lightning   anyone: whether the camp lightning alert is active
app.http("lightning", {
  methods: ["GET"],
  authLevel: "anonymous",
  route: "lightning",
  handler: async () => ({ headers: { "Cache-Control": "no-store" }, jsonBody: await lightning() }),
});
