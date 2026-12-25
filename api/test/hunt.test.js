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
  const r = await play("save", { name: "Sam", key, answers: { q2: 2, q34: [5, 0, 5], q76: "  Japan ", bogus: "x" } });
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.body.answers, { q2: 2, q34: [0, 5], q76: "Japan" });
  const cleared = await play("save", { name: "Sam", key, answers: { q76: "" }, finish: true });
  assert.deepStrictEqual(cleared.body.answers, { q2: 2, q34: [0, 5] });
  assert.ok(cleared.body.finished);
});

test("hunt managers score choice questions with the key and their own marks; written answers aren't scored", async () => {
  const { play, staff } = setup();
  assert.strictEqual((await staff(["campmaster_fasr"], "")).status, 403);
  assert.strictEqual((await staff(["huntmaster_shsr"], "key", { camp: "fasr", answers: {} })).status, 403);
  const a = (await play("start", { name: "Ana" })).body.key;
  const b = (await play("start", { name: "Ben" })).body.key;
  await play("save", { name: "Ana", key: a, answers: { q2: 2, q34: [5], q36: 1, q76: "I think it was japan!", q16: "someone" } });
  await play("save", { name: "Ben", key: b, answers: { q2: 0, q73: "Hopi" } });
  const k = await staff(["huntmaster_fasr"], "key", { camp: "fasr", answers: { q2: 2, q34: [5], q6: 99 } });
  assert.strictEqual(k.status, 400);
  await staff(["huntmaster_fasr"], "key", { camp: "fasr", answers: { q2: 2, q34: [5] } });
  let card = (await staff(["huntmaster"], "")).body.camps[0];
  // every written question is marked not scored, and only choice questions count toward the total
  const all = card.hunt.stops.flatMap((s) => s.questions);
  assert.ok(all.filter((q) => q.type === "text" || q.type === "long").every((q) => q.unscored));
  assert.ok(all.some((q) => q.id === "q76") && all.some((q) => q.id === "q16"));
  const ana = card.players.find((p) => p.name === "Ana");
  assert.strictEqual(ana.score.total, all.filter((q) => (q.type === "choice" || q.type === "multi") && !q.unscored).length);
  assert.deepStrictEqual([ana.score.right, ana.score.wrong, ana.score.unmarked, ana.score.answered], [2, 0, 1, 5]); // q36 has no key yet
  assert.ok(!("q76" in ana.score.marks) && !("q16" in ana.score.marks));
  const ben = card.players.find((p) => p.name === "Ben");
  assert.deepStrictEqual([ben.score.right, ben.score.wrong, ben.score.answered], [0, 1, 2]);
  assert.strictEqual(card.players[0].name, "Ana");
  assert.strictEqual((await staff(["huntmaster_fasr"], "grade", { camp: "fasr", key: a, id: "q16", ok: true })).status, 400); // written: not scored
  await staff(["huntmaster_fasr"], "grade", { camp: "fasr", key: a, id: "q36", ok: false });
  card = (await staff(["campadmin_fasr"], "")).body.camps[0];
  assert.deepStrictEqual([card.players[0].score.right, card.players[0].score.wrong, card.players[0].score.unmarked], [2, 1, 0]);
  // changing an answer clears the manager's mark on it
  await play("save", { name: "Ana", key: a, answers: { q36: 2 } });
  card = (await staff(["huntmaster_fasr"], "")).body.camps[0];
  assert.strictEqual(card.players[0].score.unmarked, 1);
  await staff(["huntmaster_fasr"], "delete", { camp: "fasr", key: b });
  assert.strictEqual((await staff(["huntmaster_fasr"], "")).body.camps[0].players.length, 1);
});

test("the helicopter question became pick-any, and earlier single picks and key entries still count", async () => {
  const { stores, play, staff } = setup();
  const heli = HUNTS.fasr.stops.flatMap((s) => s.questions).find((q) => q.id === "q69b");
  assert.strictEqual(heli.type, "multi");
  const a = (await play("start", { name: "Ana" })).body.key;
  const b = (await play("start", { name: "Ben" })).body.key;
  // saved before the change: a single pick, and a single-answer key
  for (const [k, pick] of [[a, 0], [b, 2]]) {
    const row = "fasr-" + k, p = stores.players.map.get(row);
    stores.players.map.set(row, { ...p, answers: { q69b: pick } });
  }
  stores.keys.map.set("fasr", { answers: { q69b: 0 } });
  const back = await play("resume", { name: "Ana", key: a });
  assert.deepStrictEqual(back.body.answers.q69b, [0]); // shows as one ticked box
  let card = (await staff(["huntmaster_fasr"], "")).body.camps[0];
  assert.deepStrictEqual(card.key.q69b, [0]);
  assert.deepStrictEqual(card.players.find((p) => p.name === "Ana").score.marks.q69b, true);
  assert.deepStrictEqual(card.players.find((p) => p.name === "Ben").score.marks.q69b, false);
  // the manager ticks the second right answer; players can now pick both
  await staff(["huntmaster_fasr"], "key", { camp: "fasr", answers: { q69b: [0, 1] } });
  const saved = await play("save", { name: "Ben", key: b, answers: { q69b: [1, 0] } });
  assert.deepStrictEqual(saved.body.answers.q69b, [0, 1]);
  card = (await staff(["huntmaster_fasr"], "")).body.camps[0];
  assert.strictEqual(card.players.find((p) => p.name === "Ben").score.marks.q69b, true);
  assert.strictEqual(card.players.find((p) => p.name === "Ana").score.marks.q69b, false);
});

test("the maps and council links are resources under Before you go", async () => {
  const { play } = setup();
  const pub = (await play("")).body;
  assert.ok(!("links" in pub));
  const start = pub.stops[0];
  assert.strictEqual(start.title, "Before you go");
  assert.deepStrictEqual(start.resources.map((l) => l.label), ["Digital camp map", "Printable camp map", "Council camp page", "Council calendar"]);
  assert.ok(start.resources.every((l) => l.url.startsWith("https://")));
});
