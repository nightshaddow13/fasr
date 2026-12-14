"use strict";
const { app } = require("@azure/functions");
const { TableClient } = require("@azure/data-tables");
const { createCampmasters, staffRequest } = require("../lib/campmasters");
const { createSchedule } = require("../lib/schedule");
const { tableStore } = require("../lib/tablestore");

const HEADERS = { "Cache-Control": "no-store" };
const send = (r) => ({ status: r.status, headers: HEADERS, jsonBody: r.body });

function service() {
  const conn = process.env.STORAGE_CONNECTION_STRING;
  if (!conn) return null;
  const table = TableClient.fromConnectionString(conn, "fasr");
  const profiles = tableStore(table, "cmprofiles");
  // Campmasters signed up for this weekend show on the public list too.
  const schedule = createSchedule({ units: tableStore(table, "units"), weekends: tableStore(table, "weekends"), profiles, events: async () => ({}) });
  return createCampmasters(tableStore(table, "campmasters"), () => new Date(), profiles, (camp) => schedule.onDuty(camp));
}

async function run(context, work) {
  const s = service();
  if (!s) return send({ status: 503, body: { error: "Storage is not set up yet." } });
  try {
    return send(await work(s));
  } catch (e) {
    context.error(e);
    return send({ status: 500, body: { error: "Something went wrong. Try again." } });
  }
}

// GET /api/campmasters?camp=fasr|shsr|cs|cojb   anyone: a camp's current listings
app.http("campmasters", {
  methods: ["GET"],
  authLevel: "anonymous",
  route: "campmasters",
  handler: (request, context) => run(context, (s) => s.publicList(request.query.get("camp") || "fasr")),
});

// GET/POST /api/staff/campmasters, POST .../bulk, POST .../delete   campmaster or campadmin
app.http("staffCampmasters", {
  methods: ["GET", "POST"],
  authLevel: "anonymous",
  route: "staff/campmasters/{action?}",
  handler: (request, context) =>
    run(context, async (s) =>
      staffRequest(s, {
        method: request.method,
        action: request.params.action || "",
        principal: request.headers.get("x-ms-client-principal"),
        contentType: request.headers.get("content-type"),
        body: request.method === "POST" ? await request.json().catch(() => null) : null,
      })
    ),
});
