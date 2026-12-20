"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { parseReport, parseCsv, unitLine, person } = require("../src/lib/import247");
const { createSchedule, scheduleRequest } = require("../src/lib/schedule");

// A made-up Ranger - Attending report in the same shape as the real export (names, phones and emails are fake).
const block = (o) => [
  "Unit/Group:," + o.unit,
  "Reservation:," + o.res,
  "Start Date:," + o.start,
  "End Date:," + o.end,
  ...(o.balance ? ['Balance Due:,"$1,200.00"'] : []),
  'Onsite Leader:,"' + (o.leader || "Pat Lee, 8135550101, pat@example.org") + '"',
  "Second Leader:," + (o.second === undefined ? "" : o.second),
  "Res Comment:," + (o.comment || ""),
  "Reserved Items:," + (o.items.includes("\n") ? '"' + o.items + '"' : o.items),
  "Office Comment:,",
].join("\n");
const REPORT = (blocks) => blocks.join("\n") + "\n\n--\n";
const A = { unit: "Lakeview Troop 541 B   (with 12 youth / 4 adult estimated attending)", res: "1AAA1", start: "2027-03-05      Arrival Time: Fri Mar 05 04:00 PM      Departure Time: Sun Mar 07 12:00 PM", end: "2027-03-06", second: '"Sam Cruz, 8135550102, sam@example.org"', comment: '"hiking, fishing"', items: "Fri Mar 05 - Sat Mar 06 Hopi" };
const B1 = { unit: "Riverside Troop 606 F   (with 30 youth / 8 adult estimated attending)", res: "1BBB1", start: "2027-03-12      Arrival Time: Fri Mar 12 07:30 PM      Departure Time: Sun Mar 14 09:00 AM", end: "2027-03-13", items: "Fri Mar 12 - Sat Mar 13 Outpost 14" };
const B2 = { unit: "Riverside Troop 606 F   (with 10 youth / 3 adult estimated attending)", res: "1BBB2", start: "2027-03-12      Arrival Time: Fri Mar 12 07:30 PM      Departure Time: Sun Mar 14 12:00 AM", end: "2027-03-13", second: '"Pat Lee, 8135550101, pat@example.org"', items: "Fri Mar 12 - Sat Mar 13 West" };
const DAY = { unit: "Riverside Troop 610 F   (with 15 youth / 0 adult estimated attending)", res: "1CCC1", start: "2027-03-20      Arrival Time: Sat Mar 20 09:00 AM      Departure Time: Sat Mar 20 04:00 PM", end: "2027-03-20", comment: "Climbing", items: "Sat Mar 20 Climbing / Rappelling (1:00 PM) reserved 15\nSat Mar 20 High C.O.P.E. (9:00 AM) reserved 15\nSat Mar 20 Wood Hall plus Kitchen Use" };
const OUT = { unit: "Pack 3084 F of Sunshine Council   (with 12 youth / 8 adult estimated attending)", res: "1DDD1", start: "2027-03-05      Arrival Time: Fri Mar 05 05:00 PM      Departure Time: Sun Mar 07 10:00 AM", end: "2027-03-06", second: "Jamie Fox", items: "Fri Mar 05 - Sat Mar 06 Arapaho" };
const GROUP = { unit: "Church Group: Example Youth Fellowship   (with 50 youth / 20 adult estimated attending)", res: "1EEE1", start: "2027-03-26", end: "2027-03-28", balance: true, comment: '"2026-11-03: (Office, Staff) Bring tables"', items: "Fri Mar 26 - Sun Mar 28 Blackfoot\nFri Mar 26 - Sun Mar 28 Gosuite\nFri Mar 26 - Sun Mar 28 Canoe (9:00 AM) reserved 63\nFri Mar 26 - Sun Mar 28 Council Ring\nFri Mar 26 - Sun Mar 28 Lakeside A + B" };
const EVENT = { unit: "228 : Example Camporee   (with 300 youth / 200 adult estimated attending)", res: "1FFF1", start: "2027-03-19", end: "2027-03-20", items: "Fri Mar 19 - Sat Mar 20 Arapaho" };
const NONAME = { unit: "   (with 0 youth / 50 adult estimated attending)", res: "1GGG1", start: "2027-03-27", end: "2027-03-27", items: "Sat Mar 27 Saunders Hall" };
const file = (parts) => REPORT([
  "In-Council,", ...(parts.inCouncil || [A, B1, B2, DAY]).map(block),
  "Out of Council,", ...(parts.out || [OUT]).map(block),
  "Non-BSA,", ...(parts.group || [GROUP]).map(block),
  "Council Event,", block(EVENT),
  "Unknown,", block(NONAME),
]);

test("reads the CSV, including quoted fields with commas and line breaks", () => {
  assert.deepStrictEqual(parseCsv('a,"b, c"\n"line1\nline2",""""\n'), [["a", "b, c"], ["line1\nline2", '"']]);
  assert.deepStrictEqual(unitLine("Lakeview Pack 101 B   (with 30 youth / 30 adult estimated attending)"), { type: "Pack", number: "101", gender: "B", district: "Lakeview", council: "", name: "", kind: "", youth: 30, adults: 30 });
  assert.strictEqual(unitLine("Troop 707 B of Sunshine Council   (with 40 youth / 10 adult estimated attending)").council, "Sunshine Council");
  const g = unitLine("Other: Example Service Unit (Example Girl Scouts)   (with 150 youth / 50 adult estimated attending)");
  assert.deepStrictEqual([g.type, g.name, g.kind, g.youth], ["Group", "Example Service Unit (Example Girl Scouts)", "Other", 150]);
  assert.strictEqual(unitLine("Other: Example Scouts   (with 50 youth / 50 adult estimated ").adults, 50); // a cut-off line
  assert.deepStrictEqual(person("Lee Park , 8135550111, Lee.Park@Example.org"), { name: "Lee Park", phone: "8135550111", email: "lee.park@example.org" });
  assert.deepStrictEqual(person("Jamie Fox"), { name: "Jamie Fox", phone: "", email: "" });
});

test("turns each reservation into a unit and skips council events and nameless ones", () => {
  const r = parseReport(file({}));
  assert.deepStrictEqual(r.reservations.map((x) => x.reservation), ["1AAA1", "1BBB1", "1BBB2", "1CCC1", "1DDD1", "1EEE1"]);
  assert.deepStrictEqual(r.skipped.map((x) => [x.reservation, x.section]), [["1FFF1", "Council Event"], ["1GGG1", "Unknown"]]);
  const a = r.reservations[0];
  assert.deepStrictEqual([a.type, a.number, a.district, a.arrive, a.depart, a.arriveTime, a.departTime, a.campsite, a.youth, a.adults], ["Troop", "541", "Lakeview", "2027-03-05", "2027-03-07", "4:00 PM", "12:00 PM", "Hopi", 12, 4]);
  assert.deepStrictEqual([a.leader, a.phone, a.email, a.leader2, a.phone2, a.email2, a.notes], ["Pat Lee", "8135550101", "pat@example.org", "Sam Cruz", "8135550102", "sam@example.org", "hiking, fishing"]);
  assert.strictEqual(r.reservations[2].leader2, ""); // second leader listed as the same person
  assert.strictEqual(r.reservations[1].campsite, "Outpost Camp (#14)");
  const day = r.reservations[3];
  assert.deepStrictEqual([day.arrive, day.depart, Object.keys(day.programs), day.buildings], ["2027-03-20", "2027-03-20", ["climbing", "highcope"], ["woodkitchen"]]);
  assert.strictEqual(r.reservations[4].leader2, "Jamie Fox");
  const g = r.reservations[5];
  assert.deepStrictEqual([g.type, g.name, g.campsite, Object.keys(g.programs), g.buildings, g.reserved, g.notes, g.depart], ["Group", "Example Youth Fellowship", "Blackfoot, Gossuite", ["boating"], ["lakeside"], ["Council Ring"], "Bring tables", "2027-03-28"]);
  assert.ok(!JSON.stringify(r).includes("1,200")); // the balance due isn't carried
  assert.match(parseReport("hello,world\n").error, /Ranger - Attending/);
});

// ---------- importing into the schedule ----------
const memory = () => {
  const map = new Map();
  return { map, list: async () => [...map].map(([rowKey, data]) => ({ rowKey, data: structuredClone(data) })), put: async (k, v) => void map.set(k, structuredClone(v)), remove: async (k) => void map.delete(k) };
};
const header = (roles) => Buffer.from(JSON.stringify({ identityProvider: "github", userDetails: "coord", userRoles: roles })).toString("base64");
function setup() {
  const stores = { units: memory(), weekends: memory(), profiles: memory(), settings: memory() };
  const service = createSchedule({ ...stores, events: async () => ({ council: [], heartland: [] }) }, () => new Date("2027-02-01T15:00:00Z"));
  const call = (action, body, roles = ["coordinator_fasr"]) => scheduleRequest(service, { method: "POST", action, principal: header(roles), contentType: "application/json", body });
  const units = () => [...stores.units.map.values()];
  return { stores, call, units };
}

test("only coordinators of that camp can import", async () => {
  const { call } = setup();
  assert.strictEqual((await call("import", { camp: "fasr", csv: file({}) }, ["campmaster_fasr"])).status, 403);
  assert.strictEqual((await call("import", { camp: "fasr", csv: file({}) }, ["coordinator_shsr"])).status, 403);
  assert.strictEqual((await call("import", { camp: "fasr", csv: "nope" })).status, 400);
});

test("previews, then imports one unit per reservation without duplicates on re-import", async () => {
  const { call, units, stores } = setup();
  const pre = await call("import", { camp: "fasr", csv: file({}) });
  assert.strictEqual(pre.status, 200);
  assert.deepStrictEqual([pre.body.preview.add.length, pre.body.preview.update.length, pre.body.preview.remove.length, pre.body.preview.skipped.length], [6, 0, 0, 2]);
  assert.strictEqual(units().length, 0); // preview changes nothing
  const done = await call("import", { camp: "fasr", csv: file({}), apply: true });
  assert.deepStrictEqual(done.body.imported, { added: 6, updated: 0, unchanged: 0, removed: 0, excluded: 0, skipped: 2 });
  assert.strictEqual(units().length, 6);
  // Troop 606's two reservations stay two units on the same weekend.
  const t606 = units().filter((u) => u.number === "606");
  assert.strictEqual(t606.length, 2);
  assert.strictEqual(t606[0].weekendId, t606[1].weekendId);
  const g = units().find((u) => u.type === "Group");
  assert.deepStrictEqual([g.name, g.campsite, g.leader2], ["Example Youth Fellowship", "Blackfoot, Gossuite", ""]);
  // Importing the same report again changes nothing.
  const again = await call("import", { camp: "fasr", csv: file({}), apply: true });
  assert.deepStrictEqual(again.body.imported, { added: 0, updated: 0, unchanged: 6, removed: 0, excluded: 0, skipped: 2 });
  assert.strictEqual(units().length, 6);
  assert.strictEqual(stores.weekends.map.size, [...new Set(units().map((u) => u.weekendId))].length);
});

test("the report wins over edits, changes update in place, and cancelled reservations are removed", async () => {
  const { call, units } = setup();
  await call("import", { camp: "fasr", csv: file({}), apply: true });
  const a = units().find((u) => u.reservation === "1AAA1");
  // A coordinator edits the unit here (the reservation stays attached) ...
  const edited = await call("unit", { ...a, youth: 99, staff: 3 });
  assert.strictEqual(edited.status, 200);
  assert.strictEqual(units().find((u) => u.id === a.id).reservation, "1AAA1");
  // ... and a newer report: 541 moved to Beard, 1BBB2 was cancelled, a new unit booked.
  const NEW = { ...A, res: "1HHH1", unit: "Fort Brooke Pack 4 F   (with 25 youth / 25 adult estimated attending)", items: "Fri Mar 05 - Sat Mar 06 Beard" };
  const next = file({ inCouncil: [{ ...A, items: "Fri Mar 05 - Sat Mar 06 Dakota" }, B1, DAY, NEW] });
  const pre = (await call("import", { camp: "fasr", csv: next, from: "2027-01-01", to: "2027-12-31" })).body.preview;
  assert.deepStrictEqual(pre.update.map((x) => x.reservation), ["1AAA1"]);
  assert.deepStrictEqual(pre.remove.map((x) => x.reservation), ["1BBB2"]);
  assert.deepStrictEqual(pre.add.map((x) => x.reservation), ["1HHH1"]);
  await call("import", { camp: "fasr", csv: next, from: "2027-01-01", to: "2027-12-31", apply: true });
  const now = units().find((u) => u.id === a.id);
  assert.deepStrictEqual([now.campsite, now.youth, now.staff], ["Dakota", 12, 3]); // report wins; staff isn't in the report so it stays
  assert.ok(!units().some((u) => u.reservation === "1BBB2"));
  // A report covering only part of the year doesn't remove units outside its dates.
  const short = file({ inCouncil: [A], out: [], group: [] });
  const p2 = (await call("import", { camp: "fasr", csv: short, from: "2027-03-01", to: "2027-03-10" })).body.preview;
  assert.deepStrictEqual(p2.remove.map((x) => x.reservation).sort(), ["1DDD1", "1HHH1"]); // both arrive Mar 5; Troop 606, 610 and the group are later
});

test("a unit entered by hand takes the reservation instead of being added twice", async () => {
  const { call, units } = setup();
  const hand = await call("unit", { camp: "fasr", type: "Troop", number: "541", arrive: "2027-03-05", depart: "2027-03-07", campsite: "Hopi", youth: 10, adults: 3, staff: 2, leader: "Pat Lee" });
  assert.strictEqual(hand.status, 200);
  const id = units()[0].id;
  const pre = (await call("import", { camp: "fasr", csv: file({}) })).body.preview;
  assert.deepStrictEqual(pre.update.map((x) => [x.reservation, x.how, x.was]), [["1AAA1", "match", "Troop 541 (entered by hand)"]]);
  await call("import", { camp: "fasr", csv: file({}), apply: true });
  const t541 = units().filter((u) => u.number === "541");
  assert.strictEqual(t541.length, 1);
  assert.deepStrictEqual([t541[0].id, t541[0].reservation, t541[0].youth, t541[0].staff, t541[0].leader2], [id, "1AAA1", 12, 2, "Sam Cruz"]);
  // Typing Troop 541 in again by hand is still refused.
  assert.strictEqual((await call("unit", { camp: "fasr", type: "Troop", number: "541", arrive: "2027-03-06", depart: "2027-03-07", youth: 1, adults: 1, leader: "X" })).status, 409);
});

test("hand-entered groups and secondary leaders", async () => {
  const { call, units } = setup();
  assert.strictEqual((await call("unit", { camp: "fasr", type: "Group", arrive: "2027-04-02", depart: "2027-04-04", youth: 1, adults: 1, leader: "X" })).status, 400);
  const ok = await call("unit", { camp: "fasr", type: "Group", name: "Example Hiking Club", arrive: "2027-04-02", depart: "2027-04-04", campsite: "Arapaho, Blackfoot", youth: 0, adults: 40, leader: "Jo Example", leader2: "Al Example", phone2: "813 555 0199" });
  assert.strictEqual(ok.status, 200);
  assert.deepStrictEqual([units()[0].number, units()[0].name, units()[0].phone2, units()[0].campsite], ["", "Example Hiking Club", "(813) 555-0199", "Arapaho, Blackfoot"]);
  assert.strictEqual((await call("unit", { camp: "fasr", type: "Troop", number: "9", arrive: "2027-04-02", depart: "2027-04-04", campsite: "Narnia", youth: 1, adults: 1, leader: "X" })).status, 400);
});

test("changes unticked in the preview are left alone", async () => {
  const { call, units } = setup();
  // First import, leaving out the group's reservation.
  const first = await call("import", { camp: "fasr", csv: file({}), apply: true, exclude: ["1eee1"] });
  assert.deepStrictEqual(first.body.imported, { added: 5, updated: 0, unchanged: 0, removed: 0, excluded: 1, skipped: 2 });
  assert.ok(!units().some((u) => u.reservation === "1EEE1"));
  // It's offered again next time.
  assert.deepStrictEqual((await call("import", { camp: "fasr", csv: file({}) })).body.preview.add.map((x) => x.reservation), ["1EEE1"]);
  // A newer report moves 541 and drops 1BBB2: keep the old 541 details and keep 1BBB2.
  const next = file({ inCouncil: [{ ...A, items: "Fri Mar 05 - Sat Mar 06 Dakota" }, B1, DAY] });
  const done = await call("import", { camp: "fasr", csv: next, from: "2027-01-01", to: "2027-12-31", apply: true, exclude: ["1AAA1", "1BBB2"] });
  assert.deepStrictEqual([done.body.imported.updated, done.body.imported.removed, done.body.imported.excluded], [0, 0, 2]);
  assert.strictEqual(units().find((u) => u.reservation === "1AAA1").campsite, "Hopi");
  assert.ok(units().some((u) => u.reservation === "1BBB2"));
});
