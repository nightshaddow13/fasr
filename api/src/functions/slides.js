"use strict";
// TV slideshow (lib/slides.js). Stored in the same table as the rest of the site.
const { app } = require("@azure/functions");
const { TableClient } = require("@azure/data-tables");
const { createSlides, slidesRequest, slidesStaffRequest } = require("../lib/slides");
const { tableStore } = require("../lib/tablestore");

const send = (r, cache = "no-store") => ({ status: r.status, headers: { "Cache-Control": cache }, jsonBody: r.body });

function service() {
  const conn = process.env.STORAGE_CONNECTION_STRING;
  if (!conn) return null;
  const table = TableClient.fromConnectionString(conn, "fasr");
  return createSlides({ shows: tableStore(table, "slides"), pictures: (camp, id) => tableStore(table, "slidepic-" + camp + "-" + id) });
}
const run = (fn) => async (request, context) => {
  const s = service();
  if (!s) return send({ status: 503, body: { error: "Storage is not set up yet." } });
  try {
    return await fn(s, request);
  } catch (e) {
    context.error(e);
    return send({ status: 500, body: { error: "Something went wrong. Try again." } });
  }
};

// GET /api/slides/{camp}: anyone (the TV). GET /api/slides/{camp}/image/{id}: one picture; an id never changes, so it caches for good.
app.http("slides", {
  methods: ["GET"],
  authLevel: "anonymous",
  route: "slides/{camp}/{action?}/{id?}",
  handler: run(async (s, request) => {
    const r = await slidesRequest(s, { method: request.method, camp: request.params.camp, action: request.params.action || "", id: request.params.id || "" });
    // An HTML slide is sandboxed by its policy; its address changes (?v=) when it's edited.
    if (r.bytes && r.policy) return { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": r.policy, "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" }, body: r.bytes };
    if (r.bytes) return { status: 200, headers: { "Content-Type": r.type, "Cache-Control": "public, max-age=31536000, immutable" }, body: r.bytes };
    return send(r, r.status === 200 ? "public, max-age=20" : "no-store");
  }),
});

// GET /api/staff/slides, POST /api/staff/slides/{settings|upload|html|delete}: slideshow managers
app.http("staffSlides", {
  methods: ["GET", "POST"],
  authLevel: "anonymous",
  route: "staff/slides/{action?}",
  handler: run(async (s, request) => send(await slidesStaffRequest(s, {
    method: request.method,
    action: request.params.action || "",
    principal: request.headers.get("x-ms-client-principal"),
    contentType: request.headers.get("content-type"),
    body: request.method === "POST" ? await request.json().catch(() => null) : null,
  }))),
});
