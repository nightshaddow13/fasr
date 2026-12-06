"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createAlerts, staffRequest: alertsRequest } = require("../src/lib/alerts");
const { createHours, staffRequest: hoursRequest } = require("../src/lib/hours");

let clock = new Date("2026-12-05T15:00:00Z");
const memory = () => {
  const map = new Map();
  return { map, list: async () => [...map].map(([rowKey, data]) => ({ rowKey, data: structuredClone(data) })), put: async (k, v) => void map.set(k, structuredClone(v)), remove: async (k) => void map.delete(k) };
};
const header = (user, roles) => Buffer.from(JSON.stringify({ identityProvider: "github", userDetails: user, userRoles: roles })).toString("base64");
const admin = { user: "boss", admin: true, roles: ["campadmin"] };
const sub = (n) => ({ endpoint: "https://push.example/" + n, keys: { p256dh: "k" + n, auth: "a" + n } });

function setup(send) {
  const alerts = memory(), subs = memory(), sent = [];
  const sender = send === null ? null : send || (async (s, payload, options) => void sent.push({ s, payload: JSON.parse(payload), options }));
  return { sent, subs, alerts, service: createAlerts({ alerts, subs, send: sender, now: () => clock }) };
}

test("only admins send alerts; the public sees active ones for their camp", async () => {
  const { service } = setup();
  assert.strictEqual((await service.create({ user: "pat", admin: false, roles: ["tradingpost"] }, { camp: "cs", message: "Hello", hours: 2 })).status, 403);
  assert.strictEqual((await service.create(admin, { camp: "cs", message: "Gate closed for the night", hours: 2 })).status, 200);
  await service.create(admin, { camp: "all", level: "warning", message: "Council wide notice", hours: 1 });
  await service.create(admin, { camp: "fasr", message: "Only Flaming Arrow", hours: 1 });
  const cs = (await service.publicList("cs")).body.alerts.map((a) => a.message);
  assert.deepStrictEqual(cs.sort(), ["Council wide notice", "Gate closed for the night"]);
  assert.deepStrictEqual((await service.publicList("all")).body.alerts.map((a) => a.message), ["Council wide notice"]);
  assert.strictEqual((await service.publicList("nope")).status, 404);
  assert.strictEqual(Object.hasOwn((await service.publicList("cs")).body.alerts[0], "createdBy"), false);
});

test("alerts end on time, and are validated", async () => {
  const { service } = setup();
  await service.create(admin, { camp: "cs", message: "Short one", hours: 1 });
  clock = new Date(clock.getTime() + 2 * 3600000);
  assert.deepStrictEqual((await service.publicList("cs")).body.alerts, []);
  for (const bad of [{ camp: "zz", message: "Hello there", hours: 1 }, { camp: "cs", message: "x", hours: 1 }, { camp: "cs", message: "Hello there", hours: 0 }, { camp: "cs", message: "Hello there", hours: 500 }]) {
    assert.strictEqual((await service.create(admin, bad)).status, 400);
  }
  clock = new Date("2026-12-05T15:00:00Z");
});

test("push goes only to phones following that camp, and dead phones are dropped", async () => {
  const dead = Object.assign(new Error("gone"), { statusCode: 410 });
  const sent = [];
  const { service, subs } = setup(async (s, payload) => { if (s.endpoint.endsWith("/dead")) throw dead; sent.push(s.endpoint); });
  await service.subscribe({ subscription: sub("a"), camps: ["cs"] });
  await service.subscribe({ subscription: sub("b"), camps: ["fasr"] });
  await service.subscribe({ subscription: { ...sub("dead") }, camps: ["cs", "fasr"] });
  const result = await service.create(admin, { camp: "cs", message: "Storm moving in", hours: 3, push: true });
  assert.deepStrictEqual(sent.sort(), ["https://push.example/a"]);
  assert.strictEqual(result.body.alerts[0].push.sent, 1);
  assert.strictEqual(result.body.alerts[0].push.failed, 1);
  assert.strictEqual((await subs.list()).length, 2);
  await service.create(admin, { camp: "all", message: "Everyone please read", hours: 3, push: true });
  assert.strictEqual(sent.length, 3); // a and b; the dead one was removed
});

test("no push keys: the alert still shows and says push was skipped", async () => {
  const { service } = setup(null);
  const r = await service.create(admin, { camp: "cs", message: "Heads up", hours: 1, push: true });
  assert.match(r.body.alerts[0].push.skipped, /not set up/);
  assert.strictEqual(r.body.pushReady, false);
});

test("subscribing checks the data, can change camps, and can stop", async () => {
  const { service, subs } = setup();
  assert.strictEqual((await service.subscribe({ subscription: { endpoint: "http://insecure", keys: {} }, camps: ["cs"] })).status, 400);
  assert.strictEqual((await service.subscribe({ subscription: sub(1), camps: [] })).status, 400);
  assert.strictEqual((await service.subscribe({ subscription: sub(1), camps: ["zz"] })).status, 400);
  await service.subscribe({ subscription: sub(1), camps: ["cs", "cs", "zz"] });
  await service.subscribe({ subscription: sub(1), camps: ["fasr", "cojb"] });
  assert.strictEqual((await subs.list()).length, 1);
  assert.deepStrictEqual((await service.mine({ endpoint: sub(1).endpoint })).body.camps, ["fasr", "cojb"]);
  await service.unsubscribe({ endpoint: sub(1).endpoint });
  assert.strictEqual((await service.mine({ endpoint: sub(1).endpoint })).body.camps, null);
});

test("alert staff route needs campadmin, JSON and a GitHub sign-in", async () => {
  const { service } = setup();
  const call = (roles, extra) => alertsRequest(service, { method: "POST", action: "", principal: header("boss", roles), contentType: "application/json", body: { camp: "cs", message: "Hello there", hours: 1 }, ...extra });
  assert.strictEqual((await call(["tradingpost"])).status, 403);
  assert.strictEqual((await call(["campmaster"])).status, 403);
  assert.strictEqual((await call(["campadmin"], { contentType: "text/plain" })).status, 415);
  assert.strictEqual((await call(["campadmin"])).status, 200);
});

const week = (extra) => ({ mon: { open: "09:00", close: "17:00" }, sat: { open: "08:00", close: "12:00" }, ...extra });
test("trading post hours: tradingpost or admin may set them, bad times are refused", async () => {
  const hours = createHours(memory(), () => clock);
  const call = (roles, body) => hoursRequest(hours, { method: "POST", action: "", principal: header("sam", roles), contentType: "application/json", body });
  assert.strictEqual((await call(["campmaster"], { camp: "cs", week: week() })).status, 403);
  assert.strictEqual((await call(["tradingpost"], { camp: "cs", week: week({ tue: { open: "17:00", close: "09:00" } }) })).status, 400);
  assert.strictEqual((await call(["tradingpost"], { camp: "cs", week: week({ tue: { open: "9am", close: "5pm" } }) })).status, 400);
  assert.strictEqual((await call(["tradingpost"], { camp: "zz", week: week() })).status, 400);
  assert.strictEqual((await call(["tradingpost"], { camp: "cs", week: week(), note: "Closed Dec 25" })).status, 200);
  const shown = (await hours.publicGet("cs")).body;
  assert.deepStrictEqual(shown.week.mon, { open: "09:00", close: "17:00" });
  assert.strictEqual(shown.week.tue, null);
  assert.strictEqual(shown.note, "Closed Dec 25");
  assert.deepStrictEqual((await hours.publicGet("fasr")).body, { week: null, note: "" });
  assert.strictEqual((await call(["campadmin"], { camp: "fasr", week: week() })).status, 200);
});
