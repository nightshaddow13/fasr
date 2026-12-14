"use strict";
const { app } = require("@azure/functions");
const { TableClient } = require("@azure/data-tables");
const { createSchedule, scheduleRequest } = require("../lib/schedule");
const { createFeeds } = require("../lib/feeds");
const { tableStore } = require("../lib/tablestore");
const { send: pushSend } = require("../lib/push");

const HEADERS = { "Cache-Control": "no-store" };
const send = (r) => ({ status: r.status, headers: HEADERS, jsonBody: r.body });
const events = createFeeds();

function service() {
  const conn = process.env.STORAGE_CONNECTION_STRING;
  if (!conn) return null;
  const table = TableClient.fromConnectionString(conn, "fasr");
  return createSchedule({ units: tableStore(table, "units"), weekends: tableStore(table, "weekends"), profiles: tableStore(table, "cmprofiles"), settings: tableStore(table, "schedrules"), devices: tableStore(table, "staffpush"), send: pushSend, events });
}

// GET /api/staff/schedule, POST /api/staff/schedule/{unit|unit-delete|event|weekend-delete|assign|signup|drop}
// coordinators (units, events, assigning) and campmasters (signing up)
app.http("staffSchedule", {
  methods: ["GET", "POST"],
  authLevel: "anonymous",
  route: "staff/schedule/{action?}",
  handler: async (request, context) => {
    const s = service();
    if (!s) return send({ status: 503, body: { error: "Storage is not set up yet." } });
    try {
      return send(await scheduleRequest(s, {
        method: request.method,
        action: request.params.action || "",
        principal: request.headers.get("x-ms-client-principal"),
        contentType: request.headers.get("content-type"),
        body: request.method === "POST" ? await request.json().catch(() => null) : null,
      }));
    } catch (e) {
      context.error(e);
      return send({ status: 500, body: { error: "Something went wrong. Try again." } });
    }
  },
});
