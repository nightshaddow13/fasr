"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createFeeds, fromCouncil, fromHeartland } = require("../src/lib/feeds");
const { parse, status, createLightning } = require("../src/lib/lightning");
const { mergeEvents } = require("../../site/js/merge");

const council = [
  { SID: "276329", LOCATION_NAME: "Flaming Arrow Scout Reservation", TITLE: "COPE/Climbing - COPE Weekend ", SDATE_FMT: "20270122", EDATE_FMT: "20270124", URL: "https://scoutingevent.com/089-COPE", CONTACT_PHONE: "555", CONTACT_EMAIL: "x@example.com" },
  { SID: "1", LOCATION_NAME: "Camp Soule", TITLE: "Elsewhere", SDATE_FMT: "20270101", EDATE_FMT: "20270101" },
];
const heartland = { events: [
  { id: "cope-2027", councilSid: "276329", venue: "fasr", title: "COPE Weekend", start: "2027-01-23", end: "2027-01-24", note: "Zipline", links: [{ label: "Bad", url: "javascript:1" }] },
  { id: "derby", venue: "tba", title: "Derby", start: "2027-04-04", end: "2027-04-04" },
] };

test("feeds keep only camp events and safe fields", () => {
  const c = fromCouncil(council);
  assert.deepStrictEqual(Object.keys(c[0]), ["id", "councilSid", "title", "start", "end", "links"]);
  assert.strictEqual(c.length, 1);
  const h = fromHeartland(heartland);
  assert.strictEqual(h.length, 1);
  assert.strictEqual(h[0].links, undefined);
});

test("one source failing does not hide the other", async () => {
  const get = createFeeds(async (url) => (url.includes("scoutcal") ? { ok: true, json: async () => council } : { ok: false, status: 404 }));
  const r = await get();
  assert.deepStrictEqual(r.ok, { council: true, heartland: false });
  assert.strictEqual(r.council.length, 1);
});

test("merge: council dates, manual then Heartland details, hidden removes", () => {
  const manual = [{ id: "cope", councilSid: "276329", title: "COPE", start: "2027-01-01", end: "2027-01-02", cost: "$1" }];
  const out = mergeEvents(manual, fromHeartland(heartland), fromCouncil(council));
  assert.strictEqual(out.length, 1);
  assert.deepStrictEqual([out[0].title, out[0].start, out[0].cost, out[0].note, out[0].links.length], ["COPE", "2027-01-22", "$1", "Zipline", 1]);
  assert.strictEqual(mergeEvents([{ ...manual[0], hidden: true }], [], fromCouncil(council)).length, 0);
});

const wrap = (widgetData) => "cb('" + JSON.stringify([{ HmacKey: "x", widgetData }]) + "')";
const quiet = { hasConnection: "Up", lxAlert: { hasAlerts: false }, closestFlash: null };

test("lightning states", () => {
  assert.deepStrictEqual(status(parse(wrap(quiet))), { state: "inactive" });
  assert.deepStrictEqual(status({ ...quiet, hasConnection: "Down" }), { state: "unknown" });
  assert.deepStrictEqual(status({ ...quiet, hasConnection: "Not Set" }), { state: "inactive" }); // other camps
  assert.deepStrictEqual(status({}), { state: "unknown" });
  assert.deepStrictEqual(status({ hasConnection: "Up", lxAlert: { hasAlerts: true }, closestFlash: { countdownmins: 29, countdownsecs: 5 } }), { state: "active", secondsLeft: 1745 });
});

test("lightning failures are unknown, and only the state is passed on", async () => {
  assert.deepStrictEqual(await createLightning(async () => { throw new Error("offline"); })(), { state: "unknown" });
  assert.deepStrictEqual(await createLightning(async () => ({ ok: true, text: async () => wrap(quiet) }))(), { state: "inactive" });
});

test("each camp gets only its own events, and no Heartland events outside Flaming Arrow", async () => {
  const get = createFeeds(async (url) => ({ ok: true, json: async () => (url.includes("scoutcal") ? council : heartland) }));
  const soule = await get("cs");
  assert.deepStrictEqual(soule.council.map((e) => e.title), ["Elsewhere"]);
  assert.deepStrictEqual(soule.heartland, []);
  assert.strictEqual((await get("shsr")).council.length, 0);
  assert.strictEqual((await get()).council.length, 1);
});
