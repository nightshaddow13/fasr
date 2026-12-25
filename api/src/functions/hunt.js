"use strict";
const { app } = require("@azure/functions");
const { TableClient } = require("@azure/data-tables");
const { createHunt, huntRequest, huntStaffRequest } = require("../lib/hunt");
const { tableStore } = require("../lib/tablestore");

const HEADERS = { "Cache-Control": "no-store" };
const send = (r) => ({ status: r.status, headers: HEADERS, jsonBody: r.body });

function service() {
  const conn = process.env.STORAGE_CONNECTION_STRING;
  if (!conn) return null;
  const table = TableClient.fromConnectionString(conn, "fasr");
  return createHunt({ players: tableStore(table, "huntplayers"), keys: tableStore(table, "huntkeys"), edits: tableStore(table, "huntedits") });
}
const body = (request) => (request.method === "POST" ? request.json().catch(() => null) : null);
const run = (fn) => async (request, context) => {
  const s = service();
  if (!s) return send({ status: 503, body: { error: "Storage is not set up yet." } });
  try {
    return send(await fn(s, request));
  } catch (e) {
    context.error(e);
    return send({ status: 500, body: { error: "Something went wrong. Try again." } });
  }
};

// GET /api/hunt/{camp}, POST /api/hunt/{camp}/{start|resume|save}: anyone (players)
app.http("hunt", {
  methods: ["GET", "POST"],
  authLevel: "anonymous",
  route: "hunt/{camp}/{action?}",
  handler: run(async (s, request) => huntRequest(s, { method: request.method, camp: request.params.camp, action: request.params.action || "", contentType: request.headers.get("content-type"), body: await body(request) })),
});

// GET /api/staff/hunt, POST /api/staff/hunt/{key|grade|delete|question|stop}: hunt managers
app.http("staffHunt", {
  methods: ["GET", "POST"],
  authLevel: "anonymous",
  route: "staff/hunt/{action?}",
  handler: run(async (s, request) => huntStaffRequest(s, { method: request.method, action: request.params.action || "", principal: request.headers.get("x-ms-client-principal"), contentType: request.headers.get("content-type"), body: await body(request) })),
});
