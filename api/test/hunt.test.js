"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createHunt, huntRequest, huntStaffRequest, HUNTS } = require("../src/lib/hunt");

const memory = () => {
  const map = new Map();
  return { map, list: async () => [...map].map(([rowKey, data]) => ({ rowKey, data: structuredClone(data) })), put: async (k, v) => void map.set(k, structuredClone(v)), remove: async (k) => void map.delete(k) };
};
const header = (user, roles) => Buffer.from(JSON.stringify({ identityProvider: "github", userDetails: user, userRoles: roles })).toString("base64");
function setup() {
  let n = 0;
  const rand = () => ((n++ * 0.37) % 1);
  const stores = { players: memory(), keys: memory() };
  const s = createHunt(stores, () => new Date("2027-03-06T14:00:00Z"), rand);
  const play = (action, body) => huntRequest(s, { method: body ? "POST" : "GET", camp: "fasr", action, contentType: "application/json", body });
  const staff = (roles, action, body) => huntStaffRequest(s, { method: body ? "POST" : "GET", action, principal: header("hm", roles), contentType: "application/json", body });
  return { stores, play, staff };
}

test("the hunt has unique question ids and valid options", () => {
  const ids = HUNTS.fasr.stops.flatMap((s) => s.questions.map((q) => q.id));
  assert.strictEqual(new Set(ids).size, ids.length);
  for (const s of HUNTS.fasr.stops) for (const q of s.questions) {
    assert.ok(["choice", "multi", "text", "long"].includes(q.type), q.id);
    if (q.type === "choice" || q.type === "multi") assert.ok(q.options.length >= 2, q.id);
  }
});

test("players start with a name, get an easy key, and resume with both", async () => {
  const { play } = setup();
  assert.strictEqual((await play("start", { name: " " })).status, 400);
  const r = await play("start", { name: "Wolf Patrol", unit: "Troop 541" });
  assert.strictEqual(r.status, 200);
  assert.match(r.body.key, /^[a-z]+-[a-z]+-\d\d$/);
  const again = await play("resume", { name: "wolf patrol", key: r.body.key.toUpperCase() });
  assert.strictEqual(again.status, 200);
  assert.strictEqual(again.body.name, "Wolf Patrol");
  assert.strictEqual((await play("resume", { name: "Eagle Patrol", key: r.body.key })).status, 404);
  const other = await play("start", { name: "Eagle Patrol" });
  assert.notStrictEqual(other.body.key, r.body.key);
});

test("answers save, are checked against the question, and the public hunt has no key", async () => {
  const { play } = setup();
  const pub = await play("");
  assert.strictEqual(pub.status, 200);
  assert.ok(!("key" in pub.body));
  const { key } = (await play("start", { name: "Sam" })).body;
  assert.strictEqual((await play("save", { name: "Sam", key, answers: { q2: 9 } })).status, 400);
  assert.strictEqual((await play("save", { name: "Sam", key: "wrong-key-11", answers: { q2: 1 } })).status, 404);
  const r = await play("save", { name: "Sam", key, answers: { q2: 2, q34: [5, 0, 5], q15: "  Japan ", bogus: "x" } });
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.body.answers, { q2: 2, q34: [0, 5], q15: "Japan" });
  const cleared = await play("save", { name: "Sam", key, answers: { q15: "" }, finish: true });
  assert.deepStrictEqual(cleared.body.answers, { q2: 2, q34: [0, 5] });
  assert.ok(cleared.body.finished);
});

test("hunt managers score with the key, accepted written answers and their own marks", async () => {
  const { play, staff } = setup();
  assert.strictEqual((await staff(["campmaster_fasr"], "")).status, 403);
  assert.strictEqual((await staff(["huntmaster_shsr"], "key", { camp: "fasr", answers: {} })).status, 403);
  const a = (await play("start", { name: "Ana" })).body.key;
  const b = (await play("start", { name: "Ben" })).body.key;
  await play("save", { name: "Ana", key: a, answers: { q2: 2, q34: [5], q15: "I think it was japan!", q16: "someone" } });
  await play("save", { name: "Ben", key: b, answers: { q2: 0, q73: "Hopi" } });
  const k = await staff(["huntmaster_fasr"], "key", { camp: "fasr", answers: { q2: 2, q34: [5], q15: "Japan, Japanese scouts", q6: 99 } });
  assert.strictEqual(k.status, 400);
  await staff(["huntmaster_fasr"], "key", { camp: "fasr", answers: { q2: 2, q34: [5], q15: "Japan, Japanese scouts" } });
  let card = (await staff(["huntmaster"], "")).body.camps[0];
  const ana = card.players.find((p) => p.name === "Ana");
  assert.deepStrictEqual([ana.score.right, ana.score.wrong, ana.score.unmarked, ana.score.answered], [3, 0, 1, 4]);
  const ben = card.players.find((p) => p.name === "Ben");
  assert.deepStrictEqual([ben.score.right, ben.score.wrong, ben.score.answered], [0, 1, 2]); // the campsite question isn't scored
  assert.strictEqual(card.players[0].name, "Ana");
  await staff(["huntmaster_fasr"], "grade", { camp: "fasr", key: a, id: "q16", ok: true });
  await staff(["huntmaster_fasr"], "grade", { camp: "fasr", key: a, id: "q15", ok: false });
  card = (await staff(["campadmin_fasr"], "")).body.camps[0];
  assert.deepStrictEqual([card.players[0].score.right, card.players[0].score.wrong], [3, 1]);
  // changing an answer clears the manager's mark on it
  await play("save", { name: "Ana", key: a, answers: { q16: "someone else" } });
  card = (await staff(["huntmaster_fasr"], "")).body.camps[0];
  assert.strictEqual(card.players[0].score.unmarked, 1);
  await staff(["huntmaster_fasr"], "delete", { camp: "fasr", key: b });
  assert.strictEqual((await staff(["huntmaster_fasr"], "")).body.camps[0].players.length, 1);
});
