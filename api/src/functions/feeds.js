"use strict";
const { app } = require("@azure/functions");
const { createFeeds } = require("../lib/feeds");
const { createLightning } = require("../lib/lightning");

const { createWeather } = require("../lib/weather");
const CAMPS = require("../lib/camps");

const feeds = createFeeds();
const lightning = Object.fromEntries(Object.keys(CAMPS).map((id) => [id, createLightning(fetch, Date.now, id)]));
// ?camp=fasr|shsr|cs|cojb (Flaming Arrow when missing)
const weather = Object.fromEntries(Object.keys(CAMPS).map((id) => [id, createWeather(fetch, Date.now, id)]));
const campOf = (request) => request.query.get("camp") || "fasr";
const unknownCamp = { status: 404, jsonBody: { error: "Unknown camp" } };

// GET /api/events      anyone: a camp's events from the council (and Heartland) feeds
app.http("events", {
  methods: ["GET"],
  authLevel: "anonymous",
  route: "events",
  handler: async (request) => {
    const camp = campOf(request);
    if (!Object.hasOwn(CAMPS, camp)) return unknownCamp;
    return { headers: { "Cache-Control": "public, max-age=300" }, jsonBody: await feeds(camp) };
  },
});

// GET /api/lightning   anyone: whether a camp's lightning alert is active
app.http("lightning", {
  methods: ["GET"],
  authLevel: "anonymous",
  route: "lightning",
  handler: async (request) => {
    const camp = campOf(request);
    if (!Object.hasOwn(CAMPS, camp)) return unknownCamp;
    return { headers: { "Cache-Control": "no-store" }, jsonBody: await lightning[camp]() };
  },
});

// GET /api/weather     anyone: a camp's forecast from the National Weather Service
app.http("weather", {
  methods: ["GET"],
  authLevel: "anonymous",
  route: "weather",
  handler: async (request) => {
    const camp = campOf(request);
    if (!Object.hasOwn(CAMPS, camp)) return unknownCamp;
    return { headers: { "Cache-Control": "public, max-age=300" }, jsonBody: await weather[camp]() };
  },
});
