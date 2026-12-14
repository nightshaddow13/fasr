"use strict";
// Trading post hours, alerts and push notifications. Storage is the same table as the campmaster listings.
const { app } = require("@azure/functions");
const { TableClient } = require("@azure/data-tables");
const { tableStore } = require("../lib/tablestore");
const { createHours, staffRequest: hoursRequest } = require("../lib/hours");
const { createAlerts, staffRequest: alertsRequest } = require("../lib/alerts");
const { createStorms } = require("../lib/storms");
const { createWeather } = require("../lib/weather");
const { createLightning } = require("../lib/lightning");
const CAMPS = require("../lib/camps");
const { timingSafeEqual } = require("node:crypto");
const { principal } = require("../lib/roles");

const HEADERS = { "Cache-Control": "no-store" };
const send = (r, headers = HEADERS) => ({ status: r.status, headers, jsonBody: r.body });

const { send: pushSend, pushReady, vapid } = require("../lib/push");
const { createSchedule } = require("../lib/schedule");

// Feeds are shared between runs so their short caches work.
const ids = Object.keys(CAMPS);
const lightning = Object.fromEntries(ids.map((id) => [id, createLightning(fetch, Date.now, id)]));
const weather = Object.fromEntries(ids.map((id) => [id, createWeather(fetch, Date.now, id)]));

function services() {
  const conn = process.env.STORAGE_CONNECTION_STRING;
  if (!conn) return null;
  const table = TableClient.fromConnectionString(conn, "fasr");
  // Campmasters on an approved shift get the camp's alerts too, on the devices they turned on (schedule.js).
  const schedule = createSchedule({ units: tableStore(table, "units"), weekends: tableStore(table, "weekends"), profiles: tableStore(table, "cmprofiles"), devices: tableStore(table, "staffpush"), events: async () => ({}) });
  const alerts = createAlerts({ alerts: tableStore(table, "alerts"), subs: tableStore(table, "push"), send: pushSend, onDuty: { list: (camp) => schedule.dutyDevices(camp), gone: (id) => schedule.deviceGone(id) } });
  return {
    hours: createHours(tableStore(table, "tradingpost")),
    alerts,
    storms: createStorms({ alerts, state: tableStore(table, "storm"), lightning, weather }),
  };
}

async function run(context, work, headers) {
  const s = services();
  if (!s) return send({ status: 503, body: { error: "Storage is not set up yet." } });
  try {
    return send(await work(s), headers);
  } catch (e) {
    context.error(e);
    return send({ status: 500, body: { error: "Something went wrong. Try again." } });
  }
}

const json = async (request) => (await request.json().catch(() => null));
const staff = (request, body) => ({
  method: request.method,
  action: request.params.action || "",
  principal: request.headers.get("x-ms-client-principal"),
  contentType: request.headers.get("content-type"),
  body,
});
const publicPost = (request, handler) => async (s) =>
  /^application\/json\b/i.test(request.headers.get("content-type") || "") ? handler(s, await json(request)) : { status: 415, body: { error: "Send JSON." } };

// GET /api/tradingpost?camp=   anyone
app.http("tradingpost", {
  methods: ["GET"], authLevel: "anonymous", route: "tradingpost",
  handler: (request, context) => run(context, (s) => s.hours.publicGet(request.query.get("camp") || "fasr"), { "Cache-Control": "public, max-age=60" }),
});
// GET/POST /api/staff/tradingpost   tradingpost or campadmin
app.http("staffTradingpost", {
  methods: ["GET", "POST"], authLevel: "anonymous", route: "staff/tradingpost",
  handler: async (request, context) => { const body = request.method === "POST" ? await json(request) : null; return run(context, (s) => hoursRequest(s.hours, staff(request, body))); },
});

// GET /api/alerts?camp=   anyone: alerts showing now ("all" gives only the ones for every camp)
app.http("alerts", {
  methods: ["GET"], authLevel: "anonymous", route: "alerts",
  handler: (request, context) => run(context, (s) => s.alerts.publicList(request.query.get("camp") || "all"), { "Cache-Control": "public, max-age=15" }),
});
// GET/POST /api/staff/alerts, POST .../delete   campadmin
app.http("staffAlerts", {
  methods: ["GET", "POST"], authLevel: "anonymous", route: "staff/alerts/{action?}",
  handler: async (request, context) => { const body = request.method === "POST" ? await json(request) : null; return run(context, (s) => alertsRequest(s.alerts, staff(request, body))); },
});

// GET /api/push/key   anyone: the public key a phone needs to subscribe
app.http("pushKey", {
  methods: ["GET"], authLevel: "anonymous", route: "push/key",
  handler: async () => (pushReady ? send({ status: 200, body: { key: vapid.pub } }, { "Cache-Control": "public, max-age=3600" }) : send({ status: 503, body: { error: "Notifications are not set up yet." } })),
});
// POST /api/push/subscribe | unsubscribe | mine   anyone: a phone manages its own subscription
app.http("pushManage", {
  methods: ["POST"], authLevel: "anonymous", route: "push/{action}",
  handler: (request, context) => {
    const action = request.params.action;
    if (!["subscribe", "unsubscribe", "mine"].includes(action)) return send({ status: 404, body: { error: "Not found." } });
    return run(context, publicPost(request, (s, body) => s.alerts[action](body)));
  },
});

// POST /api/dev/push-test   developer or campadmin: a test notification to their own signed-up phone only
app.http("devPushTest", {
  methods: ["POST"], authLevel: "anonymous", route: "dev/push-test",
  handler: (request, context) => run(context, publicPost(request, (s, body) => s.alerts.testPush(principal(request.headers.get("x-ms-client-principal")), body))),
});

// POST /api/internal/storms   the scheduled storm check (a GitHub Actions job). Needs the STORM_CRON_KEY secret in the x-storm-key header.
app.http("stormCheck", {
  methods: ["POST"], authLevel: "anonymous", route: "internal/storms",
  handler: async (request, context) => {
    const key = process.env.STORM_CRON_KEY || "", given = request.headers.get("x-storm-key") || "";
    const same = key.length >= 24 && given.length === key.length && timingSafeEqual(Buffer.from(given), Buffer.from(key));
    if (!same) return send({ status: 404, body: { error: "Not found." } });
    return run(context, async (s) => ({ status: 200, body: { checked: await s.storms() } }));
  },
});
