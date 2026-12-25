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
const FUTURE = "2026-12-13"; // a week out; "today" in these tests is 2026-12-05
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

test("automatic notices say what they're about; staff notices don't", async () => {
  const { service } = setup();
  await service.create(admin, { camp: "cs", level: "warning", message: "Thunderstorms in the forecast now.", hours: 4, kind: "forecast" });
  await service.create(admin, { camp: "cs", message: "Gate closed", hours: 2, kind: "anything else" });
  const list = (await service.publicList("cs")).body.alerts;
  assert.deepStrictEqual(list.map((a) => [a.message, a.kind]).sort(), [["Gate closed", undefined], ["Thunderstorms in the forecast now.", "forecast"]]);
  // A storm monitor notice from before kinds existed is still recognized.
  await service.create({ user: "storm monitor", admin: true, roles: [] }, { camp: "fasr", level: "warning", message: "Thunderstorms in the forecast around 9 PM. Watch the sky and follow camp staff.", hours: 4 });
  assert.strictEqual((await service.publicList("fasr")).body.alerts[0].kind, "forecast");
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
  await service.subscribe({ subscription: sub("a"), follows: { cs: FUTURE } });
  await service.subscribe({ subscription: sub("b"), follows: { fasr: FUTURE } });
  await service.subscribe({ subscription: { ...sub("dead") }, follows: { cs: FUTURE, fasr: FUTURE } });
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

test("subscribing checks the data, can change camps and dates, and can stop", async () => {
  const { service, subs } = setup();
  const bad = (follows, subscription = sub(1)) => service.subscribe({ subscription, follows });
  assert.strictEqual((await bad({ cs: FUTURE }, { endpoint: "http://insecure", keys: {} })).status, 400);
  assert.strictEqual((await bad({})).status, 400);
  assert.strictEqual((await bad({ zz: FUTURE })).status, 400);
  assert.strictEqual((await bad({ cs: "soon" })).status, 400);
  assert.strictEqual((await bad({ cs: "2026-12-04" })).status, 400); // already past
  assert.strictEqual((await bad({ cs: "2028-06-01" })).status, 400); // too far ahead
  assert.strictEqual((await bad({ cs: "2026-12-05" })).status, 200); // today counts
  await bad({ fasr: FUTURE, cojb: "2026-12-20" });
  assert.strictEqual((await subs.list()).length, 1);
  assert.deepStrictEqual((await service.mine({ endpoint: sub(1).endpoint })).body.follows, { fasr: FUTURE, cojb: "2026-12-20" });
  await service.unsubscribe({ endpoint: sub(1).endpoint });
  assert.strictEqual((await service.mine({ endpoint: sub(1).endpoint })).body.follows, null);
});

test("a camp stops sending to a phone after its end date, and finished phones are dropped", async () => {
  const { service, sent, subs } = setup();
  await service.subscribe({ subscription: sub("a"), follows: { cs: "2026-12-06", fasr: "2026-12-30" } });
  await service.subscribe({ subscription: sub("b"), follows: { cs: "2026-12-05" } });
  await service.create(admin, { camp: "cs", message: "Today both get it", hours: 1, push: true });
  assert.deepStrictEqual(sent.map((x) => x.s.endpoint).sort(), ["https://push.example/a", "https://push.example/b"]);
  sent.length = 0;
  clock = new Date("2026-12-07T15:00:00Z"); // Monday: Soule dates have passed for a; b has no dates left
  await service.create(admin, { camp: "cs", message: "Nobody follows Soule now", hours: 1, push: true });
  assert.deepStrictEqual(sent, []);
  await service.create(admin, { camp: "all", message: "Council wide, a still follows Flaming Arrow", hours: 1, push: true });
  assert.deepStrictEqual(sent.map((x) => x.s.endpoint), ["https://push.example/a"]);
  assert.deepStrictEqual((await service.mine({ endpoint: sub("a").endpoint })).body.follows, { fasr: "2026-12-30" });
  assert.strictEqual((await subs.list()).length, 1);
  clock = new Date("2026-12-05T15:00:00Z");
});

test("a camp admin sends and sees alerts for their camp only", async () => {
  const { service } = setup();
  const ann = { user: "ann", admin: false, roles: ["campadmin_cs"] };
  assert.strictEqual((await service.create(ann, { camp: "cs", message: "Soule only notice", hours: 2 })).status, 200);
  assert.strictEqual((await service.create(ann, { camp: "fasr", message: "Not her camp", hours: 2 })).status, 403);
  assert.strictEqual((await service.create(ann, { camp: "all", message: "Not for all camps", hours: 2 })).status, 403);
  await service.create(admin, { camp: "all", message: "Council wide notice", hours: 2 });
  await service.create(admin, { camp: "fasr", message: "Flaming Arrow notice", hours: 2 });
  const seen = (await service.list(ann)).body;
  assert.deepStrictEqual(seen.alerts.map((a) => a.message), ["Soule only notice"]);
  assert.deepStrictEqual(seen.me, { admin: false, camps: ["cs"] });
  const fasrId = (await service.list(admin)).body.alerts.find((a) => a.camp === "fasr").id;
  assert.strictEqual((await service.remove(ann, { id: fasrId })).status, 404);
  assert.strictEqual((await service.remove(admin, { id: fasrId })).status, 200);
  assert.strictEqual((await service.list(admin)).body.alerts.length, 2);
});

test("alert staff route needs campadmin, JSON and a GitHub sign-in", async () => {
  const { service } = setup();
  const call = (roles, extra) => alertsRequest(service, { method: "POST", action: "", principal: header("boss", roles), contentType: "application/json", body: { camp: "cs", message: "Hello there", hours: 1 }, ...extra });
  assert.strictEqual((await call(["tradingpost"])).status, 403);
  assert.strictEqual((await call(["campmaster", "tradingpost_cs"])).status, 403);
  assert.strictEqual((await call(["campadmin_fasr"])).status, 403);
  assert.strictEqual((await call(["campadmin_cs"])).status, 200);
  assert.strictEqual((await call(["campadmin"], { contentType: "text/plain" })).status, 415);
  assert.strictEqual((await call(["campadmin"])).status, 200);
});

const week = () => undefined; // weekly hours no longer exist; the field is ignored
test("trading post hours: tradingpost or admin may set them, bad times are refused", async () => {
  const hours = createHours(memory(), () => clock);
  const call = (roles, body) => hoursRequest(hours, { method: "POST", action: "", principal: header("sam", roles), contentType: "application/json", body });
  assert.strictEqual((await call(["campmaster"], { camp: "cs", week: week() })).status, 403);
  assert.strictEqual((await call(["tradingpost"], { camp: "cs", special: [{ date: "2099-01-01", open: "17:00", close: "09:00" }] })).status, 400);
  assert.strictEqual((await call(["tradingpost"], { camp: "cs", special: [{ date: "2099-01-01", open: "9am", close: "5pm" }] })).status, 400);
  assert.strictEqual((await call(["tradingpost"], { camp: "zz", week: week() })).status, 400);
  assert.strictEqual((await call(["tradingpost"], { camp: "cs", week: week(), note: "Closed Dec 25" })).status, 200);
  const shown = (await hours.publicGet("cs")).body;
  assert.strictEqual(shown.week, undefined); // no weekly hours
  assert.strictEqual(shown.note, "Closed Dec 25");
  assert.deepStrictEqual((await hours.publicGet("fasr")).body, { special: [], note: "" });
  assert.strictEqual((await call(["campadmin"], { camp: "fasr", week: week() })).status, 200);
});

test("trading post roles can be limited to one camp", async () => {
  const hours = createHours(memory(), () => clock);
  const call = (roles, body) => hoursRequest(hours, { method: "POST", action: "", principal: header("sam", roles), contentType: "application/json", body });
  assert.strictEqual((await call(["tradingpost_cs"], { camp: "cs", week: week() })).status, 200);
  assert.strictEqual((await call(["tradingpost_cs"], { camp: "fasr", week: week() })).status, 403);
  assert.strictEqual((await call(["campadmin_fasr"], { camp: "fasr", week: week() })).status, 200); // a camp admin holds every role at their camp
  assert.strictEqual((await call(["campadmin_fasr"], { camp: "cs", week: week() })).status, 403);
  const list = (roles) => hoursRequest(hours, { method: "GET", action: "", principal: header("sam", roles) });
  const mine = (await list(["tradingpost_cs"])).body;
  assert.deepStrictEqual(mine.camps, ["cs"]);
  assert.deepStrictEqual(mine.hours.map((h) => h.camp), ["cs"]);
  assert.strictEqual((await list(["campmaster"])).status, 403);
});

test("route lists in staticwebapp.config.json name every role for every camp", () => {
  const { roleNames } = require("../src/lib/roles");
  const config = require("../../site/staticwebapp.config.json");
  const roles = (route) => (config.routes.find((r) => r.route === route) || {}).allowedRoles;
  const same = (a, b) => assert.deepStrictEqual([...a].sort(), [...b].sort());
  same(roles("/campmaster.html"), roleNames("campmaster"));
  same(roles("/campmaster"), roleNames("campmaster"));
  same(roles("/tradingpost.html"), roleNames("tradingpost"));
  same(roles("/sendalert.html"), roleNames("campadmin"));
  same(roles("/coordinator.html"), roleNames("coordinator"));
  same(roles("/coordinator"), roleNames("coordinator"));
  same(roles("/huntmaster.html"), roleNames("huntmaster"));
  same(roles("/huntmaster"), roleNames("huntmaster"));
  same(roles("/slideshow.html"), roleNames("slideshow"));
  same(roles("/slideshow"), roleNames("slideshow"));
  const staff = [...new Set([...roleNames("campmaster"), ...roleNames("tradingpost"), ...roleNames("coordinator"), ...roleNames("huntmaster"), ...roleNames("slideshow")])];
  same(roles("/staff.html"), staff);
  same(roles("/api/staff/*"), staff);
});

test("trading post hours: hours are posted per date", async () => {
  const hours = createHours(memory(), () => clock);
  const call = (body) => hoursRequest(hours, { method: "POST", action: "", principal: header("sam", ["tradingpost_cs"]), contentType: "application/json", body });
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(clock);
  const later = (n) => new Date(Date.parse(today + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
  const special = [
    { date: later(9), open: "", close: "", note: "Closed for Christmas" },
    { date: later(2), open: "10:00", close: "14:00", note: "Winter camp early hours" },
    { date: later(-20), open: "09:00", close: "10:00", note: "Already over" },
  ];
  assert.strictEqual((await call({ camp: "cs", week: week(), special })).status, 200);
  const shown = (await hours.publicGet("cs")).body;
  assert.deepStrictEqual(shown.special.map((x) => x.date), [later(2), later(9)]); // sorted, past one dropped
  assert.deepStrictEqual(shown.special[1], { date: later(9), open: "", close: "", note: "Closed for Christmas" });
  for (const bad of [
    { date: "2026-02-30" },
    { date: later(3), open: "10:00" },
    { date: later(3), open: "14:00", close: "10:00" },
    { date: later(900), open: "10:00", close: "12:00" },
  ]) assert.strictEqual((await call({ camp: "cs", week: week(), special: [bad] })).status, 400);
  // the same date twice keeps the last one
  await call({ camp: "cs", week: week(), special: [{ date: later(4), open: "09:00", close: "10:00" }, { date: later(4), open: "11:00", close: "12:00" }] });
  assert.deepStrictEqual((await hours.publicGet("cs")).body.special.map((x) => x.open), ["11:00"]);
});

test("storm check: announces lightning and forecast storms once each, never repeats", async () => {
  const { createStorms } = require("../src/lib/storms");
  const made = [], states = new Map();
  const alerts = { create: async (who, body) => { made.push(body); return { status: 200 }; } };
  const state = { list: async () => [...states].map(([rowKey, data]) => ({ rowKey, data })), put: async (k, v) => states.set(k, v) };
  let lx = { state: "inactive" }, storm = null;
  const t = new Date("2026-07-10T15:00:00Z");
  const check = createStorms({ alerts, state, lightning: new Proxy({}, { get: (_, camp) => async () => (camp === "cs" ? lx : { state: "inactive" }) }), weather: new Proxy({}, { get: (_, camp) => async () => (camp === "cs" ? { state: "ok", storm } : { state: "ok", storm: null }) }), now: () => t });
  await check();
  assert.strictEqual(made.length, 0);
  lx = { state: "active", secondsLeft: 1800 };
  await check(); await check();
  assert.strictEqual(made.length, 1); // announced once, not every run
  assert.deepStrictEqual([made[0].camp, made[0].level, made[0].push, made[0].kind], ["cs", "warning", true, "lightning"]);
  lx = { state: "unknown" };
  await check();
  lx = { state: "active" };
  await check();
  assert.strictEqual(made.length, 1); // an unreadable feed in between does not reset it
  lx = { state: "inactive" };
  await check();
  lx = { state: "active" };
  await check();
  assert.strictEqual(made.length, 2); // a new lightning alert is announced again
  storm = { start: "2026-07-10T23:00:00Z", end: "2026-07-11T01:00:00Z", chance: 60 }; // 8 hours away
  await check();
  assert.strictEqual(made.length, 2);
  storm = { start: "2026-07-10T17:00:00Z", end: "2026-07-10T19:00:00Z", chance: 60 }; // 2 hours away
  await check(); await check();
  assert.strictEqual(made.length, 3);
  assert.match(made[2].message, /Thunderstorms in the forecast around/);
  assert.strictEqual(made[2].kind, "forecast"); // so the site folds it into its thunderstorm banner
});

test("developer push test goes only to the caller's own signed-up phone", async () => {
  const { service, sent } = setup();
  await service.subscribe({ subscription: sub(1), follows: { cs: FUTURE } });
  await service.subscribe({ subscription: sub(2), follows: { cs: FUTURE } });
  const dev = { user: "dee", admin: false, roles: ["developer"] };
  assert.strictEqual((await service.testPush({ user: "pat", admin: false, roles: ["tradingpost"] }, { endpoint: sub(1).endpoint })).status, 403);
  assert.strictEqual((await service.testPush(null, { endpoint: sub(1).endpoint })).status, 403);
  assert.strictEqual((await service.testPush(dev, { endpoint: "https://push.example/unknown" })).status, 404);
  const ok = await service.testPush(dev, { endpoint: sub(1).endpoint, message: "Hello phone", level: "warning" });
  assert.strictEqual(ok.status, 200);
  assert.strictEqual(sent.length, 1);
  assert.strictEqual(sent[0].s.endpoint, sub(1).endpoint);
  assert.strictEqual(sent[0].payload.body, "Hello phone");
  assert.strictEqual(sent[0].payload.level, "warning");
  assert.strictEqual((await service.testPush(dev, { endpoint: sub(1).endpoint })).status, 429);
  clock = new Date(clock.getTime() + 11000);
  assert.strictEqual((await service.testPush(admin, { endpoint: sub(1).endpoint })).status, 200);
  assert.strictEqual(sent.length, 2);
  const { service: none } = setup(null);
  assert.strictEqual((await none.testPush(dev, { endpoint: sub(1).endpoint })).status, 503);
});
