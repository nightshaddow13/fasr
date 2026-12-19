"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createCampmasters, staffRequest, staffUser } = require("../src/lib/campmasters");

const NOW = () => new Date("2026-12-05T15:00:00Z");
function setup() {
  const map = new Map();
  const store = {
    list: async () => [...map].map(([rowKey, data]) => ({ rowKey, data: structuredClone(data) })),
    put: async (k, v) => void map.set(k, structuredClone(v)),
    remove: async (k) => void map.delete(k),
  };
  return createCampmasters(store, NOW);
}
const header = (user, roles, identityProvider = "github") => Buffer.from(JSON.stringify({ identityProvider, userDetails: user, userRoles: roles })).toString("base64");
const admin = { user: "boss", admin: true };
const pat = { user: "pat", admin: false };
const entry = (extra) => Object.assign({ name: "Pat Example", phone: "863-555-0101", expires: "2027-01-31" }, extra);

test("only GitHub or Microsoft users with a staff role count", () => {
  assert.strictEqual(staffUser(null), null);
  assert.strictEqual(staffUser("not base64 json"), null);
  assert.strictEqual(staffUser(header("x", ["authenticated"])), null);
  assert.strictEqual(staffUser(header("x", ["campadmin"], "twitter")), null);
  assert.deepStrictEqual(staffUser(header("Pat@Outlook.com", ["campmaster_cs"], "aad")), { user: "pat@outlook.com", admin: false, manage: [], post: ["cs"] });
  const ALL = ["fasr", "shsr", "cs", "cojb"];
  assert.deepStrictEqual(staffUser(header("Pat", ["campmaster"])), { user: "pat", admin: false, manage: [], post: ALL });
  assert.deepStrictEqual(staffUser(header("Pat", ["campmaster_cs"])), { user: "pat", admin: false, manage: [], post: ["cs"] });
  assert.deepStrictEqual(staffUser(header("Ann", ["campadmin_cs"])), { user: "ann", admin: false, manage: ["cs"], post: ["cs"] });
  assert.strictEqual(staffUser(header("Sam", ["tradingpost", "campmaster_nowhere"])), null);
});

test("public list hides expired listings and private fields", async () => {
  const s = setup();
  await s.save(admin, entry({ owner: "Pat" }));
  await s.save(admin, entry({ name: "Today", expires: "2026-12-05" }));
  const r = await s.publicList();
  assert.deepStrictEqual(r.body.campmasters.map((c) => c.name), ["Pat Example", "Today"]);
  assert.deepStrictEqual(Object.keys(r.body.campmasters[0]), ["name", "phone", "starts", "expires"]);
  assert.strictEqual(r.body.campmasters[0].phone, "(863) 555-0101");
});

test("a listing shows only between its start and end dates", async () => {
  const s = setup();
  await s.save(admin, entry({ name: "Later", starts: "2026-12-06" }));
  await s.save(admin, entry({ name: "Now", starts: "2026-12-05" }));
  const saved = await s.save(admin, entry({ name: "Blank start" }));
  assert.strictEqual(saved.body.campmasters.find((c) => c.name === "Blank start").starts, "2026-12-05");
  assert.deepStrictEqual((await s.publicList()).body.campmasters.map((c) => c.name), ["Blank start", "Now"]);
});

test("bad input is refused", async () => {
  const s = setup();
  for (const bad of [{ name: "" }, { phone: "123" }, { expires: "2026-12-04" }, { expires: "2027-02-30" }, { expires: "2099-01-01" }, { owner: "no spaces" }, { starts: "soon" }, { starts: "2027-02-01" }]) {
    assert.strictEqual((await s.save(admin, entry(bad))).status, 400, JSON.stringify(bad));
  }
});

test("a campmaster can only write and remove their own listing", async () => {
  const s = setup();
  const other = (await s.save(admin, entry({ name: "Other", owner: "sam" }))).body.campmasters[0];
  await s.save(pat, entry({ id: other.id, owner: "sam" }));
  await s.save(pat, entry({ phone: "813 555 0102" }));
  const mine = (await s.list(pat)).body.campmasters;
  assert.strictEqual(mine.length, 1);
  assert.strictEqual(mine[0].owner, "pat");
  assert.strictEqual(mine[0].phone, "(813) 555-0102");
  assert.strictEqual((await s.list(admin)).body.campmasters.find((c) => c.id === other.id).name, "Other");
  assert.strictEqual((await s.remove(pat, { id: other.id })).status, 404);
  assert.strictEqual((await s.remove(pat, { id: mine[0].id })).status, 200);
});

test("bulk add is admin only and all-or-nothing", async () => {
  const s = setup();
  assert.strictEqual((await s.bulk(pat, { entries: [entry()] })).status, 403);
  assert.strictEqual((await s.bulk(admin, { entries: [entry(), entry({ phone: "1" })] })).status, 400);
  assert.strictEqual((await s.list(admin)).body.campmasters.length, 0);
  assert.strictEqual((await s.bulk(admin, { entries: [entry({ owner: "a" }), entry({ owner: "a" })] })).status, 400);
  assert.strictEqual((await s.bulk(admin, { entries: [entry(), entry({ name: "Two" })] })).body.campmasters.length, 2);
});

test("staff routing checks sign-in and content type", async () => {
  const s = setup();
  const base = { method: "POST", action: "", principal: header("boss", ["campadmin"]), contentType: "application/json", body: entry() };
  assert.strictEqual((await staffRequest(s, { ...base, principal: null })).status, 403);
  assert.strictEqual((await staffRequest(s, { ...base, contentType: "text/plain" })).status, 415);
  assert.strictEqual((await staffRequest(s, { ...base, action: "nope" })).status, 404);
  // Adding is done on the campmaster schedule now; the desk can only remove old listings.
  assert.strictEqual((await staffRequest(s, base)).status, 410);
  assert.strictEqual((await staffRequest(s, { ...base, action: "bulk", body: { entries: [entry()] } })).status, 410);
  assert.strictEqual((await staffRequest(s, { ...base, action: "profile" })).status, 410);
  await s.save(admin, entry());
  const id = (await s.list(admin)).body.campmasters[0].id;
  assert.strictEqual((await staffRequest(s, { ...base, action: "delete", body: { id } })).status, 200);
});

test("each camp has its own list, and older records count as Flaming Arrow", async () => {
  const s = setup();
  await s.save(admin, entry({ name: "Arrow", owner: "pat" })); // no camp given
  await s.save(pat, entry({ name: "Soule", camp: "cs" }));
  assert.deepStrictEqual((await s.publicList()).body.campmasters.map((c) => c.name), ["Arrow"]);
  assert.deepStrictEqual((await s.publicList("cs")).body.campmasters.map((c) => c.name), ["Soule"]);
  assert.strictEqual((await s.publicList("shsr")).body.campmasters.length, 0);
  assert.strictEqual((await s.list(pat)).body.campmasters.length, 2);
  assert.strictEqual((await s.save(admin, entry({ camp: "cs", owner: "pat" }))).status, 400);
  assert.strictEqual((await s.save(admin, entry({ camp: "nowhere" }))).status, 400);
  assert.strictEqual((await s.publicList("nowhere")).status, 404);
});

test("a camp admin runs only their own camp; a camp-limited campmaster only theirs", async () => {
  const s = setup();
  const soule = staffUser(header("ann", ["campadmin_cs"])), arrow = staffUser(header("fay", ["campadmin_fasr"])), cm = staffUser(header("pat", ["campmaster_cs"]));
  assert.strictEqual((await s.save(soule, entry({ camp: "cs", name: "At Soule", owner: "pat" }))).status, 200);
  assert.strictEqual((await s.save(soule, entry({ camp: "fasr", name: "Wrong camp" }))).status, 403);
  assert.strictEqual((await s.save(cm, entry({ camp: "fasr", name: "Wrong camp" }))).status, 403);
  assert.strictEqual((await s.save(cm, entry({ camp: "cs", name: "Pat renamed", owner: "someone-else" }))).status, 200);
  const seenBySoule = (await s.list(soule)).body;
  assert.deepStrictEqual(seenBySoule.campmasters.map((c) => [c.name, c.owner]), [["Pat renamed", "pat"]]);
  assert.deepStrictEqual(seenBySoule.me.manage, ["cs"]);
  assert.strictEqual((await s.list(arrow)).body.campmasters.length, 0);
  const id = seenBySoule.campmasters[0].id;
  assert.strictEqual((await s.save(arrow, entry({ id, camp: "fasr" }))).status, 403);
  assert.strictEqual((await s.remove(arrow, { id })).status, 404);
  assert.strictEqual((await s.bulk(soule, { entries: [entry({ camp: "cs", name: "A", owner: "a1" }), entry({ camp: "fasr", name: "B", owner: "b1" })] })).status, 403);
  assert.strictEqual((await s.list(soule)).body.campmasters.length, 1);
  assert.strictEqual((await s.bulk(soule, { entries: [entry({ camp: "cs", name: "A", owner: "a1" })] })).status, 200);
  assert.strictEqual((await s.remove(soule, { id })).status, 200);
});

test("saved people: a camp admin's listings are remembered and can be picked again, forgotten, and kept apart by camp", async () => {
  const { createCampmasters } = require("../src/lib/campmasters");
  const mem = () => { const m = new Map(); return { list: async () => [...m].map(([rowKey, data]) => ({ rowKey, data })), put: async (k, v) => m.set(k, v), remove: async (k) => m.delete(k) }; };
  const service = createCampmasters(mem(), () => new Date("2026-12-06T15:00:00Z"), mem());
  const boss = { user: "boss", admin: false, manage: ["cs"], post: ["cs"] };
  const own = { user: "pat", admin: false, manage: [], post: ["cs"] };
  const listing = { camp: "cs", name: "Pat Lee", phone: "8135550100", starts: "2026-12-07", expires: "2026-12-09" };
  let r = await service.save(boss, listing);
  assert.strictEqual(r.body.saved.length, 1);
  r = await service.save(boss, { ...listing, phone: "(813) 555-0100", expires: "2026-12-20" }); // same person again
  assert.strictEqual(r.body.saved.length, 1);
  assert.deepStrictEqual([r.body.saved[0].name, r.body.saved[0].phone], ["Pat Lee", "(813) 555-0100"]);
  assert.deepStrictEqual((await service.list(own)).body.saved, []); // a campmaster does not see the saved list
  assert.strictEqual((await service.saveProfile(own, { camp: "cs", name: "X Y", phone: "8135550101" })).status, 403);
  assert.strictEqual((await service.saveProfile(boss, { camp: "fasr", name: "X Y", phone: "8135550101" })).status, 403); // not their camp
  assert.strictEqual((await service.saveProfile(boss, { camp: "cs", name: "Sam Roe", phone: "123" })).status, 400);
  r = await service.saveProfile(boss, { camp: "cs", name: "Sam Roe", phone: "8135550102", owner: "samroe" });
  assert.deepStrictEqual(r.body.saved.map((p) => p.name), ["Pat Lee", "Sam Roe"]);
  const sam = r.body.saved[1];
  assert.strictEqual((await service.removeProfile(own, { id: sam.id })).status, 404);
  r = await service.removeProfile(boss, { id: sam.id });
  assert.deepStrictEqual(r.body.saved.map((p) => p.name), ["Pat Lee"]);
  assert.strictEqual(r.body.campmasters.length, 2); // both listings stay
});
