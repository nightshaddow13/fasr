"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createSchedule, scheduleRequest } = require("../src/lib/schedule");
const { createCampmasters } = require("../src/lib/campmasters");
const { createAlerts } = require("../src/lib/alerts");

const memory = () => {
  const map = new Map();
  return { map, list: async () => [...map].map(([rowKey, data]) => ({ rowKey, data: structuredClone(data) })), put: async (k, v) => void map.set(k, structuredClone(v)), remove: async (k) => void map.delete(k) };
};
const header = (user, roles) => Buffer.from(JSON.stringify({ identityProvider: "github", userDetails: user, userRoles: roles })).toString("base64");
const clock = new Date("2027-03-03T15:00:00Z"); // a Wednesday
const EVENTS = { fasr: { council: [{ id: "council-77", title: "Spring Camporee", start: "2027-03-19", end: "2027-03-21" }], heartland: [] } };

function setup() {
  const stores = { units: memory(), weekends: memory(), profiles: memory(), settings: memory(), devices: memory() };
  const sent = [];
  const send = async (s, payload) => { if (s.endpoint.includes("gone")) throw Object.assign(new Error("gone"), { statusCode: 410 }); sent.push({ endpoint: s.endpoint, ...JSON.parse(payload) }); };
  const service = createSchedule({ ...stores, send, events: async (camp) => EVENTS[camp] || { council: [], heartland: [] } }, () => clock);
  const call = (user, roles, action, body) => scheduleRequest(service, { method: body ? "POST" : "GET", action, principal: header(user, roles), contentType: "application/json", body });
  return { stores, service, call, sent };
}
const device = (n) => ({ endpoint: "https://push.example/" + n, keys: { p256dh: "k" + n, auth: "a" + n } });
const unit = (over = {}) => ({ camp: "fasr", type: "Troop", number: "541", arrive: "2027-03-05", depart: "2027-03-07", campsite: "Hopi", youth: 12, adults: 4, leader: "Pat Lee", phone: "813-555-0101", email: "pat@example.org", programs: { archery: { youth: 8, adult: 2 }, bogus: { youth: 1 } }, buildings: ["saunders", "nope"], ...over });
const COORD = ["coordinator_fasr"], CM = ["campmaster_fasr"];

test("only coordinators and campmasters can use the schedule", async () => {
  const { call } = setup();
  assert.strictEqual((await call("tp", ["tradingpost_fasr"], "")).status, 403);
  assert.strictEqual((await call("x", [], "")).status, 403);
  assert.strictEqual((await call("cm", CM, "")).status, 200);
  assert.strictEqual((await call("co", COORD, "")).status, 200);
  assert.strictEqual((await call("ad", ["campadmin"], "")).status, 200, "camp admins coordinate too");
  assert.strictEqual((await scheduleRequest(setup().service, { method: "POST", action: "unit", principal: header("co", COORD), contentType: "text/plain", body: unit() })).status, 415);
});

test("adding units builds weekends; overlapping stays share one", async () => {
  const { call, stores } = setup();
  let r = await call("co", COORD, "unit", unit());
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  assert.strictEqual(r.body.weekends.length, 1);
  const u = r.body.weekends[0].units[0];
  assert.deepStrictEqual(u.programs, { archery: { youth: 8, adult: 2 } }, "unknown program areas are dropped");
  assert.deepStrictEqual(u.buildings, ["saunders"]);
  assert.strictEqual(u.phone, "(813) 555-0101");
  r = await call("co", COORD, "unit", unit({ number: "12", type: "Pack", arrive: "2027-03-06", depart: "2027-03-08" }));
  assert.strictEqual(r.body.weekends.length, 1, "overlapping stay joins the weekend");
  assert.strictEqual(r.body.weekends[0].end, "2027-03-08", "and the weekend grows to cover it");
  r = await call("co", COORD, "unit", unit({ number: "99", arrive: "2027-03-12", depart: "2027-03-14" }));
  assert.strictEqual(r.body.weekends.length, 2);
  assert.strictEqual((await call("co", ["coordinator_cs"], "unit", unit())).status, 403, "another camp's coordinator can't add here");
  assert.strictEqual((await call("cm", CM, "unit", unit())).status, 403, "campmasters can't add units");
  assert.strictEqual((await call("co", COORD, "unit", unit({ depart: "2027-03-01" }))).status, 400);
  assert.strictEqual((await call("co", COORD, "unit", unit({ youth: -1 }))).status, 400);
  assert.strictEqual((await call("co", COORD, "unit", unit({ type: "Gang" }))).status, 400);
  assert.strictEqual((await call("co", COORD, "unit", unit({ campsite: "Osprey" }))).status, 400, "Flaming Arrow campsites come from the list");
  assert.strictEqual((await call("co", COORD, "unit", unit({ campsite: "Outpost Camp (#14)", number: "88" }))).status, 200);
  assert.strictEqual((await call("co", COORD, "unit", unit({ camp: "cs", campsite: "Anywhere" }))).status, 403, "(other camps type it, but this coordinator is Flaming Arrow's)");
  // Removing the last unit of a weekend with nobody signed up removes the weekend.
  const lone = r.body.weekends[1];
  r = await call("co", COORD, "unit-delete", { id: lone.units[0].id });
  assert.strictEqual(r.body.weekends.length, 1);
  assert.strictEqual(stores.weekends.map.size, 1);
});

test("calendar events can be marked as needing campmasters", async () => {
  const { call } = setup();
  let r = await call("co", COORD, "event", { camp: "fasr", eventId: "council-77" });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body.weekends[0].title, "Spring Camporee");
  assert.strictEqual(r.body.weekends[0].start, "2027-03-19");
  r = await call("co", COORD, "event", { camp: "fasr", eventId: "council-77" });
  assert.strictEqual(r.body.weekends.length, 1, "marking twice adds it once");
  assert.strictEqual((await call("co", COORD, "event", { camp: "fasr", eventId: "council-404" })).status, 404, "only real calendar events");
  // A unit coming to the event joins its weekend.
  r = await call("co", COORD, "unit", unit({ arrive: "2027-03-19", depart: "2027-03-21" }));
  assert.strictEqual(r.body.weekends.length, 1);
  assert.strictEqual(r.body.weekends[0].units.length, 1);
  assert.strictEqual((await call("co", COORD, "weekend-delete", { id: r.body.weekends[0].id })).status, 400, "can't remove a weekend with units");
});

test("campmasters sign up for Primary or Secondary, once each", async () => {
  const { call, stores } = setup();
  let r = await call("co", COORD, "unit", unit());
  const wk = r.body.weekends[0].id;
  // A campmaster sees units without leader contacts until they sign up.
  r = await call("ana", CM, "");
  assert.strictEqual(r.body.weekends[0].units[0].phone, undefined);
  assert.strictEqual(r.body.weekends[0].units[0].email, undefined);
  assert.strictEqual((await call("ana", CM, "signup", { weekendId: wk, slot: "primary" })).status, 400, "needs a name and phone the first time");
  r = await call("ana", CM, "signup", { weekendId: wk, slot: "primary", name: "Ana Ruiz", phone: "8135550199" });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  assert.deepStrictEqual({ name: r.body.weekends[0].primary.name, mine: r.body.weekends[0].primary.mine, pending: r.body.weekends[0].primary.pending }, { name: "Ana Ruiz", mine: true, pending: true });
  assert.strictEqual(r.body.weekends[0].units[0].phone, undefined, "no leader contacts while waiting for approval");
  assert.strictEqual((await call("cm", CM, "review", { weekendId: wk, slot: "primary", approve: true })).status, 404, "campmasters can't approve");
  r = await call("co", COORD, "review", { weekendId: wk, slot: "primary", approve: true });
  assert.strictEqual(r.body.weekends[0].primary.pending, false);
  r = await call("ana", CM, "");
  assert.strictEqual(r.body.weekends[0].units[0].phone, "(813) 555-0101", "approved: now they see the leader's contact");
  assert.strictEqual(stores.profiles.map.size, 1, "their name and phone are saved");
  assert.strictEqual((await call("ana", CM, "signup", { weekendId: wk, slot: "secondary" })).status, 400, "not both slots");
  assert.strictEqual((await call("bo", CM, "signup", { weekendId: wk, slot: "primary", name: "Bo", phone: "8135550111" })).status, 409, "taken");
  r = await call("bo", CM, "signup", { weekendId: wk, slot: "secondary", name: "Bo Diaz", phone: "8135550111" });
  assert.strictEqual(r.body.weekends[0].secondary.name, "Bo Diaz");
  await call("co", COORD, "review", { weekendId: wk, slot: "secondary", approve: true });
  r = await call("bo", CM, "");
  assert.strictEqual(r.body.weekends[0].primary.phone, "(813) 555-0199", "a working campmaster sees their partner's phone");
  assert.strictEqual((await call("cy", ["campmaster_cs"], "signup", { weekendId: wk, slot: "primary" })).status, 404, "other camps can't");
  r = await call("ana", CM, "drop", { weekendId: wk });
  assert.strictEqual(r.body.weekends[0].primary, null);
  assert.strictEqual((await call("ana", CM, "drop", { weekendId: wk })).status, 400);
});

test("coordinators assign saved campmasters; signed-up campmasters show on the public list for their weekend", async () => {
  const { call, stores, service } = setup();
  let r = await call("co", COORD, "unit", unit({ arrive: "2027-03-02", depart: "2027-03-04" })); // covers "today"
  const wk = r.body.weekends[0].id;
  await stores.profiles.put("p1", { id: "p1", camp: "fasr", name: "Cal Ng", phone: "(813) 555-0122", owner: "cal" });
  r = await call("co", COORD, "");
  assert.strictEqual(r.body.people.length, 1);
  r = await call("co", COORD, "assign", { weekendId: wk, slot: "primary", personId: "p1" });
  assert.strictEqual(r.body.weekends[0].primary.name, "Cal Ng");
  assert.strictEqual((await call("co", COORD, "assign", { weekendId: wk, slot: "secondary", personId: "p1" })).status, 400, "same person twice");
  assert.strictEqual((await call("cm", CM, "assign", { weekendId: wk, slot: "secondary", personId: "p1" })).status, 404, "campmasters can't assign");
  // Public list: the on-duty campmaster appears, after nothing else, with no GitHub name.
  const cms = createCampmasters(memory(), () => clock, stores.profiles, (camp) => service.onDuty(camp));
  const pub = await cms.publicList("fasr");
  assert.deepStrictEqual(pub.body.campmasters, [{ name: "Cal Ng", phone: "(813) 555-0122", starts: "2027-03-02", expires: "2027-03-04" }], "no Primary/Secondary label on the public list");
  assert.deepStrictEqual((await cms.publicList("cs")).body.campmasters, []);
  r = await call("co", COORD, "assign", { weekendId: wk, slot: "primary", personId: "" });
  assert.strictEqual(r.body.weekends[0].primary, null);
  assert.deepStrictEqual((await cms.publicList("fasr")).body.campmasters, []);
});

test("coordinators add campmasters, optionally linked to a GitHub username", async () => {
  const { call } = setup();
  let r = await call("co", COORD, "person", { camp: "fasr", name: "Dee Fox", phone: "813-555-0177", owner: "@DeeFox" });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  assert.deepStrictEqual(r.body.people.map((p) => [p.name, p.phone, p.owner]), [["Dee Fox", "(813) 555-0177", "deefox"]]);
  assert.strictEqual((await call("co", COORD, "person", { camp: "fasr", name: "Dee Fox", phone: "8135550177" })).status, 400, "no duplicates");
  assert.strictEqual((await call("co", COORD, "person", { camp: "fasr", name: "Other", phone: "8135550100", owner: "deefox" })).status, 400, "a GitHub name once per camp");
  assert.strictEqual((await call("co", COORD, "person", { camp: "fasr", name: "Bad", phone: "123" })).status, 400);
  assert.strictEqual((await call("co", COORD, "person", { camp: "fasr", name: "Bad", phone: "8135550100", owner: "no spaces" })).status, 400);
  assert.strictEqual((await call("cm", CM, "person", { camp: "fasr", name: "Me", phone: "8135550100" })).status, 403, "campmasters can't add people");
  assert.strictEqual((await call("co", ["coordinator_cs"], "person", { camp: "fasr", name: "X", phone: "8135550100" })).status, 403);
  const id = r.body.people[0].id;
  r = await call("co", COORD, "person", { id, camp: "fasr", name: "Dee Fox", phone: "8135550178", owner: "deefox" });
  assert.strictEqual(r.body.people[0].phone, "(813) 555-0178", "updated in place");
  // Linked: when Dee signs in and signs up, their saved name and phone are used, with nothing to type.
  r = await call("co", COORD, "unit", unit());
  const wk = r.body.weekends[0].id;
  r = await call("deefox", CM, "signup", { weekendId: wk, slot: "secondary" });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  assert.deepStrictEqual([r.body.weekends[0].secondary.name, r.body.weekends[0].secondary.mine], ["Dee Fox", true]);
  r = await call("co", COORD, "person-delete", { id });
  assert.strictEqual(r.body.people.length, 0);
});

test("a coordinator can undo Needs campmasters for an event", async () => {
  const { call } = setup();
  let r = await call("co", COORD, "event", { camp: "fasr", eventId: "council-77" });
  r = await call("cm", CM, "signup", { weekendId: r.body.weekends[0].id, slot: "primary", name: "Ana", phone: "8135550199" });
  assert.strictEqual((await call("cm", CM, "event-delete", { camp: "fasr", eventId: "council-77" })).status, 403, "campmasters can't");
  r = await call("co", COORD, "event-delete", { camp: "fasr", eventId: "council-77" });
  assert.strictEqual(r.body.weekends.length, 0, "no units: the weekend goes");
  // With a unit booked, the weekend stays for it, without the event.
  await call("co", COORD, "event", { camp: "fasr", eventId: "council-77" });
  await call("co", COORD, "unit", unit({ arrive: "2027-03-19", depart: "2027-03-21" }));
  r = await call("co", COORD, "event-delete", { camp: "fasr", eventId: "council-77" });
  assert.strictEqual(r.body.weekends.length, 1);
  assert.deepStrictEqual([r.body.weekends[0].eventId, r.body.weekends[0].title, r.body.weekends[0].units.length], ["", "", 1]);
  assert.strictEqual((await call("co", COORD, "event-delete", { camp: "fasr", eventId: "council-77" })).status, 200, "undoing twice is harmless");
});

test("sign-ups wait for a coordinator: declined frees the spot, and only approved campmasters show publicly", async () => {
  const { call, stores, service } = setup();
  let r = await call("co", COORD, "unit", unit({ arrive: "2027-03-02", depart: "2027-03-04" })); // covers "today"
  const wk = r.body.weekends[0].id;
  await call("ana", CM, "signup", { weekendId: wk, slot: "primary", name: "Ana Ruiz", phone: "8135550199" });
  const cms = createCampmasters(memory(), () => clock, stores.profiles, (camp) => service.onDuty(camp));
  assert.deepStrictEqual((await cms.publicList("fasr")).body.campmasters, [], "waiting: not on the public list");
  assert.strictEqual((await call("bo", CM, "signup", { weekendId: wk, slot: "primary", name: "Bo", phone: "8135550111" })).status, 409, "the spot is held while waiting");
  r = await call("co", COORD, "review", { weekendId: wk, slot: "primary", approve: false });
  assert.strictEqual(r.body.weekends[0].primary, null, "declined: the spot is open again");
  assert.strictEqual((await call("co", COORD, "review", { weekendId: wk, slot: "primary", approve: true })).status, 400, "nothing to approve");
  await call("ana", CM, "signup", { weekendId: wk, slot: "primary" });
  await call("co", COORD, "review", { weekendId: wk, slot: "primary", approve: true });
  assert.deepStrictEqual((await cms.publicList("fasr")).body.campmasters.map((c) => c.name), ["Ana Ruiz"], "approved: shows publicly");
  // A coordinator's own assignment needs no approval.
  await stores.profiles.put("p9", { id: "p9", camp: "fasr", name: "Cal Ng", phone: "(813) 555-0122", owner: "" });
  r = await call("co", COORD, "assign", { weekendId: wk, slot: "secondary", personId: "p9" });
  assert.strictEqual(r.body.weekends[0].secondary.pending, false);
});

test("a campmaster holds at most the camp's limit of weekends; weekends within 30 days don't count", async () => {
  const { call } = setup();
  // Clock is 2027-03-03. Five weekends well out (April-May), and one this week.
  const far = ["2027-04-09", "2027-04-16", "2027-04-23", "2027-04-30", "2027-05-07"];
  for (const [i, d] of far.entries()) await call("co", COORD, "unit", unit({ number: String(100 + i), arrive: d, depart: new Date(Date.parse(d) + 2 * 86400000).toISOString().slice(0, 10) }));
  let r = await call("co", COORD, "unit", unit({ number: "9", arrive: "2027-03-05", depart: "2027-03-07" }));
  const ids = Object.fromEntries(r.body.weekends.map((w) => [w.start, w.id]));
  assert.strictEqual(r.body.rules.fasr.limit, 3);
  const sign = (d, slot = "primary") => call("ana", CM, "signup", { weekendId: ids[d], slot, name: "Ana", phone: "8135550199" });
  for (const d of far.slice(0, 3)) assert.strictEqual((await sign(d)).status, 200);
  r = await sign(far[3]);
  assert.strictEqual(r.status, 400, "a fourth far-out weekend is over the limit");
  assert.match(r.body.error, /up to 3 weekends/);
  assert.strictEqual((await sign("2027-03-05")).status, 200, "a weekend in the next 30 days doesn't count");
  r = await call("ana", CM, "");
  assert.strictEqual(r.body.me.held.fasr, 3);
  // Dropping one frees room; a coordinator can raise the limit.
  await call("ana", CM, "drop", { weekendId: ids[far[0]] });
  assert.strictEqual((await sign(far[3])).status, 200);
  assert.strictEqual((await sign(far[4])).status, 400);
  assert.strictEqual((await call("cm", CM, "rules", { camp: "fasr", limit: 9 })).status, 403, "campmasters can't change it");
  assert.strictEqual((await call("co", COORD, "rules", { camp: "fasr", limit: 0 })).status, 400);
  r = await call("co", COORD, "rules", { camp: "fasr", limit: 4 });
  assert.strictEqual(r.body.rules.fasr.limit, 4);
  assert.strictEqual(r.body.rules.cs.limit, 3, "per camp");
  assert.strictEqual((await sign(far[4])).status, 200);
});

test("the 30-day exemption is configurable per camp", async () => {
  const { call } = setup();
  // Clock 2027-03-03. Weekends on Mar 26 (23 days out) and Apr 9, 16 (37, 44 days out).
  for (const [i, d] of ["2027-03-26", "2027-04-09", "2027-04-16"].entries()) await call("co", COORD, "unit", unit({ number: String(i + 1), arrive: d, depart: d }));
  let r = await call("co", COORD, "rules", { camp: "fasr", limit: 1, soonDays: 30 });
  assert.deepStrictEqual(r.body.rules.fasr, { limit: 1, soonDays: 30 });
  const ids = Object.fromEntries(r.body.weekends.map((w) => [w.start, w.id]));
  const sign = (d) => call("ana", CM, "signup", { weekendId: ids[d], slot: "primary", name: "Ana", phone: "8135550199" });
  assert.strictEqual((await sign("2027-04-09")).status, 200);
  assert.strictEqual((await sign("2027-03-26")).status, 200, "23 days out: exempt at 30");
  await call("ana", CM, "drop", { weekendId: ids["2027-03-26"] });
  await call("co", COORD, "rules", { camp: "fasr", limit: 1, soonDays: 14 });
  r = await sign("2027-03-26");
  assert.strictEqual(r.status, 400, "with 14 days it counts");
  assert.match(r.body.error, /give everyone a chance to volunteer/);
  assert.strictEqual((await call("co", COORD, "rules", { camp: "fasr", limit: 1, soonDays: 500 })).status, 400);
  assert.strictEqual((await call("co", COORD, "rules", { camp: "fasr", limit: 1, soonDays: 0 })).status, 200, "0: nothing is exempt");
});

test("coordinators get sign-up notices; campmasters hear back and get camp alerts during approved shifts", async () => {
  const { call, sent, stores, service } = setup();
  let r = await call("co", COORD, "unit", unit({ arrive: "2027-03-02", depart: "2027-03-04" })); // covers "today"
  const wk = r.body.weekends[0].id;
  assert.strictEqual((await call("cm", CM, "notify", { subscription: device(1), coordinator: ["fasr"] })).status, 403, "campmasters can't hear about sign-ups");
  assert.strictEqual((await call("co", COORD, "notify", { subscription: device(2), shifts: true })).status, 403, "coordinator-only accounts have no shifts");
  assert.deepStrictEqual((await call("co", COORD, "notify", { subscription: device(2), coordinator: ["fasr"] })).body, { coordinator: ["fasr"], shifts: false });
  assert.deepStrictEqual((await call("co", COORD, "notify-mine", { endpoint: device(2).endpoint })).body, { coordinator: ["fasr"], shifts: false });
  assert.strictEqual((await call("ana", CM, "notify", { subscription: device(3), shifts: true })).status, 200);
  await call("ana", CM, "signup", { weekendId: wk, slot: "primary", name: "Ana Ruiz", phone: "8135550199" });
  assert.strictEqual(sent.length, 1);
  assert.strictEqual(sent[0].endpoint, device(2).endpoint);
  assert.match(sent[0].body, /Ana Ruiz signed up as Primary campmaster for Tue, Mar 2 – Thu, Mar 4/);
  assert.strictEqual(sent[0].url, "/coordinator.html?camp=fasr");
  // Camp alerts: not while waiting for approval.
  const alerts = createAlerts({ alerts: memory(), subs: memory(), send: async (s, payload) => sent.push({ endpoint: s.endpoint, alert: JSON.parse(payload).body }), now: () => clock, onDuty: { list: (c) => service.dutyDevices(c), gone: (id) => service.deviceGone(id) } });
  assert.deepStrictEqual(await alerts.push({ camp: "fasr", level: "warning", message: "Lightning" }), { sent: 0, failed: 0 });
  await call("co", COORD, "review", { weekendId: wk, slot: "primary", approve: true });
  assert.deepStrictEqual([sent.at(-1).endpoint, sent.at(-1).title, sent.at(-1).body], [device(3).endpoint, "Sign-up approved", "You're the Primary campmaster for Tue, Mar 2 – Thu, Mar 4."]);
  assert.deepStrictEqual(await alerts.push({ camp: "fasr", level: "warning", message: "Lightning" }), { sent: 1, failed: 0 }, "on duty: gets the camp's alert");
  assert.strictEqual(sent.at(-1).endpoint, device(3).endpoint);
  assert.deepStrictEqual(await alerts.push({ camp: "cs", level: "info", message: "Soule" }), { sent: 0, failed: 0 }, "not another camp's");
  assert.deepStrictEqual(await alerts.push({ camp: "all", level: "info", message: "All" }), { sent: 1, failed: 0 }, "council-wide alerts too");
  // Turning both off removes the device; a device that has gone away is dropped.
  await call("ana", CM, "notify", { subscription: device(3), shifts: false });
  assert.deepStrictEqual(await alerts.push({ camp: "fasr", level: "info", message: "x" }), { sent: 0, failed: 0 });
  await call("co", COORD, "notify", { subscription: device("gone"), coordinator: ["fasr"] });
  await call("cm", CM, "signup", { weekendId: wk, slot: "secondary", name: "Cy", phone: "8135550111" });
  assert.ok(![...stores.devices.map.values()].some((d) => d.endpoint.includes("gone")), "dead devices are dropped");
});

test("coordinators adjust a weekend's attendance (with staff); units carry a staff count too", async () => {
  const { call } = setup();
  let r = await call("co", COORD, "unit", unit({ youth: 12, adults: 4, staff: 2 }));
  const wk = r.body.weekends[0].id;
  assert.deepStrictEqual(r.body.weekends[0].totals, { youth: 12, adults: 4, staff: 2, adjusted: false, fromUnits: { youth: 12, adults: 4, staff: 2 } });
  assert.strictEqual((await call("co", COORD, "unit", unit({ staff: -1 }))).status, 400);
  r = await call("co", COORD, "attendance", { weekendId: wk, youth: 250, adults: 80, staff: 20 });
  assert.deepStrictEqual(r.body.weekends[0].totals, { youth: 250, adults: 80, staff: 20, adjusted: true, fromUnits: { youth: 12, adults: 4, staff: 2 } });
  assert.strictEqual((await call("ana", CM, "")).body.weekends[0].totals.youth, 250, "campmasters see the adjusted numbers");
  assert.strictEqual((await call("cm", CM, "attendance", { weekendId: wk, youth: 1 })).status, 404, "campmasters can't change it");
  assert.strictEqual((await call("co", COORD, "attendance", { weekendId: wk, youth: 1.5 })).status, 400);
  r = await call("co", COORD, "attendance", { weekendId: wk, clear: true });
  assert.strictEqual(r.body.weekends[0].totals.adjusted, false);
  assert.strictEqual(r.body.weekends[0].totals.youth, 12);
});

test("the same unit can't be booked twice for overlapping dates; a Troop and a Pack can share a number", async () => {
  const { call } = setup();
  let r = await call("co", COORD, "unit", unit({ type: "Troop", number: "541" }));
  const id = r.body.weekends[0].units[0].id;
  r = await call("co", COORD, "unit", unit({ type: "Troop", number: "541", arrive: "2027-03-06", depart: "2027-03-08" }));
  assert.strictEqual(r.status, 409);
  assert.match(r.body.error, /Troop 541 is already booked Fri, Mar 5 – Sun, Mar 7/);
  assert.strictEqual((await call("co", COORD, "unit", unit({ type: "Pack", number: "541" }))).status, 200, "Pack 541 is a different unit");
  assert.strictEqual((await call("co", COORD, "unit", unit({ type: "Troop", number: "541", arrive: "2027-03-12", depart: "2027-03-14" }))).status, 200, "another weekend is fine");
  assert.strictEqual((await call("co", COORD, "unit", unit({ id, type: "Troop", number: "541", youth: 20 }))).status, 200, "updating the same entry is fine");
  assert.strictEqual((await call("co", ["coordinator_cs"], "unit", unit({ camp: "cs", campsite: "" }))).status, 200, "another camp is separate");
});

test("campmasters can be linked by GitHub username or Microsoft email", () => {
  const { accountOf } = require("../src/lib/roles");
  assert.strictEqual(accountOf("@JSmith"), "jsmith");
  assert.strictEqual(accountOf(" Pat.Lee@Outlook.com "), "pat.lee@outlook.com");
  assert.strictEqual(accountOf(""), "");
  assert.strictEqual(accountOf("no spaces"), null);
  assert.strictEqual(accountOf("pat@nowhere"), null);
});
