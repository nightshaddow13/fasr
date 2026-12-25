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
  const stores = { players: memory(), keys: memory(), edits: memory() };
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

const flat = (hunt) => hunt.stops.flatMap((s) => s.questions.map((q) => ({ ...q, stop: s.id })));

test("hunt managers edit questions in place, and players and the answer key see the change", async () => {
  const { play, staff } = setup();
  const edit = (body) => staff(["huntmaster_fasr"], "question", { camp: "fasr", op: "save", ...body });
  assert.strictEqual((await staff(["huntmaster_shsr"], "question", { camp: "fasr", op: "save", id: "q2", question: {} })).status, 403);
  const a = (await play("start", { name: "Ana" })).body.key;
  await play("save", { name: "Ana", key: a, answers: { q2: 2, q14: 1 } });
  await staff(["huntmaster_fasr"], "key", { camp: "fasr", answers: { q2: 2 } });
  // checks what's sent
  assert.strictEqual((await edit({ id: "q2", question: { type: "choice", q: "Acres?", options: ["Only one"] } })).status, 400);
  assert.strictEqual((await edit({ id: "q2", question: { type: "poll", q: "Acres?", options: ["a", "b"] } })).status, 400);
  assert.strictEqual((await edit({ id: "q2", question: { type: "choice", q: "Acres?", options: ["a", "b"], link: { label: "x", url: "javascript:alert(1)" } } })).status, 400);
  // new wording, a fixed option and one more option keep the id, the saved answer and the key
  const q2 = flat((await play("")).body).find((q) => q.id === "q2");
  const r = await edit({ id: "q2", question: { type: "choice", q: "How many acres is camp today?", options: [...q2.options.slice(0, 3), "366 acres!", "1,500 acres"], link: { label: "Council camp page", url: "https://tampabayscouting.org/camps/flaming-arrow-scout-reservation" } } });
  assert.deepStrictEqual(r.body, { id: "q2" });
  const now = flat((await play("")).body).find((q) => q.id === "q2");
  assert.strictEqual(now.q, "How many acres is camp today?");
  assert.strictEqual(now.options.length, 5);
  assert.strictEqual(now.link.label, "Council camp page");
  assert.strictEqual((await play("save", { name: "Ana", key: a, answers: { q2: 4 } })).status, 200); // the new option can be picked
  await play("save", { name: "Ana", key: a, answers: { q2: 2 } });
  let card = (await staff(["huntmaster_fasr"], "")).body.camps[0];
  assert.strictEqual(card.key.q2, 2);
  assert.strictEqual(card.players[0].score.marks.q2, true);
  // a choice question can be set to not scored, and back
  await edit({ id: "q2", question: { ...now, unscored: true } });
  card = (await staff(["huntmaster_fasr"], "")).body.camps[0];
  assert.ok(!("q2" in card.players[0].score.marks));
  await edit({ id: "q2", question: { ...now, unscored: false } });
  card = (await staff(["huntmaster_fasr"], "")).body.camps[0];
  assert.strictEqual(card.players[0].score.marks.q2, true);
  // taking the link off clears it
  await edit({ id: "q2", question: { type: "choice", q: q2.q, options: now.options } });
  const back = flat((await play("")).body).find((q) => q.id === "q2");
  assert.ok(!("link" in back) && back.q === q2.q);
  // putting a question back as written in code clears the edit
  const q6 = flat((await play("")).body).find((q) => q.id === "q6");
  await edit({ id: "q6", question: { ...q6, q: "Lightning alarm: how close?" } });
  assert.ok(flat((await play("")).body).find((q) => q.id === "q6").edited);
  await edit({ id: "q6", question: q6 });
  assert.deepStrictEqual(flat((await play("")).body).find((q) => q.id === "q6"), q6);
});

test("a change that would misread old answers gives the question a new id, and the old one can come back", async () => {
  const { play, staff } = setup();
  const edit = (body) => staff(["huntmaster_fasr"], "question", { camp: "fasr", op: "save", ...body });
  const a = (await play("start", { name: "Ana" })).body.key;
  await play("save", { name: "Ana", key: a, answers: { q14: 1 } });
  // nobody answered q18 yet: fewer options keep the id
  assert.deepStrictEqual((await edit({ id: "q18", question: { type: "choice", q: "Dock type?", options: ["Floating dock", "Crib dock"] } })).body, { id: "q18" });
  // q14 was answered: fewer options start it fresh, in the same place
  const r = await edit({ id: "q14", question: { type: "choice", q: "How tall is the rappelling tower (in feet)?", options: ["35", "40"] } });
  assert.strictEqual(r.body.replaced, "q14");
  const nid = r.body.id;
  const climbing = (await play("")).body.stops.find((s) => s.id === "climbing").questions.map((q) => q.id);
  assert.deepStrictEqual(climbing, ["q13b", nid, "q15b", "q16"]);
  let card = (await staff(["huntmaster_fasr"], "")).body.camps[0];
  assert.deepStrictEqual(card.removed.map((x) => [x.id, x.replacedBy]), [["q14", nid]]);
  assert.strictEqual(card.players[0].score.answered, 0); // the old answer is set aside
  // bringing the old version back shows its answer again
  await staff(["huntmaster_fasr"], "question", { camp: "fasr", op: "restore", id: "q14" });
  card = (await staff(["huntmaster_fasr"], "")).body.camps[0];
  assert.strictEqual(card.players[0].score.answered, 1);
  assert.deepStrictEqual(card.removed, []);
  // written to pick-one is a new type, so it gets a new id too once answered; short to paragraph doesn't
  await play("save", { name: "Ana", key: a, answers: { q76: "owl" } });
  assert.deepStrictEqual((await edit({ id: "q76", question: { type: "long", q: "Ask about Wood Badge." } })).body, { id: "q76" });
  assert.ok((await edit({ id: "q76", question: { type: "choice", q: "Critter?", options: ["Owl", "Bear"] } })).body.replaced);
});

test("hunt managers add questions where they want them, edit them, and take questions out", async () => {
  const { play, staff } = setup();
  const q = (body) => staff(["huntmaster_fasr"], "question", { camp: "fasr", ...body });
  assert.strictEqual((await q({ op: "save", stop: "nowhere", question: { type: "text", q: "Hello?" } })).status, 400);
  assert.strictEqual((await q({ op: "save", stop: "chapel", after: "q2", question: { type: "text", q: "Hello?" } })).status, 400); // q2 isn't in the Chapel stop
  const first = (await q({ op: "save", stop: "chapel", question: { type: "multi", q: "What do you see in the Chapel?", options: ["Benches", "A cross", "A bell"] } })).body.id;
  const last = (await q({ op: "save", stop: "chapel", after: "q51b", question: { type: "text", q: "Write a short prayer or thought." } })).body.id;
  const mid = (await q({ op: "save", stop: "chapel", after: "q50b", question: { type: "choice", q: "Is the Chapel open-air?", options: ["Yes", "No"] } })).body.id;
  assert.strictEqual(new Set([first, last, mid]).size, 3);
  const chapel = () => play("").then((r) => r.body.stops.find((s) => s.id === "chapel").questions);
  assert.deepStrictEqual((await chapel()).map((x) => x.id), [first, "q50b", mid, "q51b", last]);
  assert.ok((await chapel()).find((x) => x.id === last).unscored); // written: not scored
  // players answer new questions, and the key scores them
  const a = (await play("start", { name: "Ana" })).body.key;
  assert.strictEqual((await play("save", { name: "Ana", key: a, answers: { [mid]: 0, [first]: [0, 2], [last]: "Thanks" } })).status, 200);
  await staff(["huntmaster_fasr"], "key", { camp: "fasr", answers: { [mid]: 0, [first]: [0, 2] } });
  let card = (await staff(["huntmaster_fasr"], "")).body.camps[0];
  const total = flat(HUNTS.fasr).filter((x) => !x.unscored).length;
  assert.strictEqual(card.players[0].score.total, total + 2);
  assert.strictEqual(card.players[0].score.right, 2);
  // edit a new question in place; pick-one to pick-any keeps the id and the answer
  assert.deepStrictEqual((await q({ op: "save", id: mid, question: { type: "multi", q: "Is the Chapel open-air?", options: ["Yes", "No"] } })).body, { id: mid });
  card = (await staff(["huntmaster_fasr"], "")).body.camps[0];
  assert.deepStrictEqual(card.players[0].answers[mid], [0]);
  assert.strictEqual(card.players[0].score.marks[mid], true);
  // take one from code and one new one out; both can come back
  await q({ op: "remove", id: "q50b" });
  await q({ op: "remove", id: first });
  assert.deepStrictEqual((await chapel()).map((x) => x.id), [mid, "q51b", last]);
  card = (await staff(["huntmaster_fasr"], "")).body.camps[0];
  assert.deepStrictEqual(card.removed.map((x) => x.id), ["q50b", first]);
  assert.strictEqual(card.players[0].score.total, total);
  assert.strictEqual((await play("save", { name: "Ana", key: a, answers: { q50b: 1 } })).body.answers.q50b, undefined); // can't answer a removed question
  await q({ op: "restore", id: "q50b" });
  assert.deepStrictEqual((await chapel()).map((x) => x.id), ["q50b", mid, "q51b", last]);
  assert.strictEqual((await q({ op: "save", id: first, question: { type: "text", q: "Gone?" } })).status, 404); // removed: bring it back first
  assert.strictEqual((await q({ op: "save", id: "nope", question: { type: "text", q: "Gone?" } })).status, 404);
  assert.strictEqual((await q({ op: "shuffle" })).status, 400);
});

test("the right answer saves with the question, for new and edited questions", async () => {
  const { play, staff } = setup();
  const q = (body) => staff(["huntmaster_fasr"], "question", { camp: "fasr", op: "save", ...body });
  const key = async () => (await staff(["huntmaster_fasr"], "")).body.camps[0].key;
  // a new question with its answer
  assert.strictEqual((await q({ stop: "chapel", question: { type: "choice", q: "Open-air?", options: ["Yes", "No"] }, answer: 5 })).status, 400);
  const r = await q({ stop: "chapel", question: { type: "multi", q: "What do you see?", options: ["Benches", "A cross", "A bell"] }, answer: [2, 0] });
  assert.deepStrictEqual(r.body, { id: r.body.id, answer: [0, 2] });
  assert.deepStrictEqual((await key())[r.body.id], [0, 2]);
  assert.strictEqual((await play("")).status, 200);
  // edit an existing question's answer; null clears it
  await q({ id: "q14", question: { type: "choice", q: "How tall is the rappelling tower (in feet)?", options: ["30", "35", "40", "45"] }, answer: 1 });
  assert.strictEqual((await key()).q14, 1);
  await q({ id: "q14", question: { type: "choice", q: "How tall is the rappelling tower (in feet)?", options: ["30", "35", "40", "45"] }, answer: null });
  assert.ok(!("q14" in (await key())));
  // nobody answered q18: fewer options with a new answer keeps the id even though it had a key entry
  await q({ id: "q18", question: { type: "choice", q: "Dock?", options: ["a", "b", "c", "d", "e"] }, answer: 4 });
  assert.deepStrictEqual((await q({ id: "q18", question: { type: "choice", q: "Dock?", options: ["a", "b"] }, answer: 1 })).body, { id: "q18", answer: 1 });
  // once answered, the same change starts it fresh and the answer goes to the new id; the old key entry stays put
  const a = (await play("start", { name: "Ana" })).body.key;
  await play("save", { name: "Ana", key: a, answers: { q18: 1 } });
  const fresh = (await q({ id: "q18", question: { type: "choice", q: "Dock?", options: ["b", "z"] }, answer: 0 })).body;
  assert.strictEqual(fresh.replaced, undefined); // still two options, so nothing to start fresh
  const cut = (await q({ id: "q18", question: { type: "text", q: "Dock?" }, answer: 0 })).body;
  assert.strictEqual(cut.replaced, "q18");
  assert.ok(!("answer" in cut)); // written: no answer
  // not scored: the answer is ignored
  assert.deepStrictEqual((await q({ id: "q6", question: { type: "choice", q: "Lightning?", options: ["1", "3"], unscored: true }, answer: 0 })).body, { id: "q6" });
});

test("hunt managers add sections, rename them, put questions in them, and take them out", async () => {
  const { play, staff } = setup();
  const stop = (body) => staff(["huntmaster_fasr"], "stop", { camp: "fasr", ...body });
  const q = (body) => staff(["huntmaster_fasr"], "question", { camp: "fasr", op: "save", ...body });
  assert.strictEqual((await staff(["huntmaster_shsr"], "stop", { camp: "fasr", op: "save", stop: { title: "Pool" } })).status, 403);
  assert.strictEqual((await stop({ op: "save", stop: { title: "" } })).status, 400);
  assert.strictEqual((await stop({ op: "save", after: "nowhere", stop: { title: "Pool" } })).status, 400);
  // a new section after the Chapel, and one at the very end
  const pool = (await stop({ op: "save", after: "chapel", stop: { title: "Trading Post", text: "Walk to the Trading Post by Wood Hall." } })).body.id;
  const ids = async () => (await play("")).body.stops.map((s) => s.id);
  const order = await ids();
  assert.strictEqual(order[order.indexOf("chapel") + 1], pool);
  const last = (await stop({ op: "save", after: order[order.length - 1], stop: { title: "Wrap-up" } })).body.id;
  assert.notStrictEqual(pool, last);
  assert.strictEqual((await ids()).at(-1), last);
  // questions go in the new section, with right answers, and players answer them
  const nq = (await q({ stop: pool, question: { type: "choice", q: "What does the Trading Post sell?", options: ["Snacks", "Canoes"] }, answer: 0 })).body.id;
  const tp = (await play("")).body.stops.find((s) => s.id === pool);
  assert.deepStrictEqual([tp.title, tp.text, tp.questions.map((x) => x.id)], ["Trading Post", "Walk to the Trading Post by Wood Hall.", [nq]]);
  const a = (await play("start", { name: "Ana" })).body.key;
  await play("save", { name: "Ana", key: a, answers: { [nq]: 0 } });
  let card = (await staff(["huntmaster_fasr"], "")).body.camps[0];
  assert.strictEqual(card.players[0].score.right, 1);
  assert.ok(card.players[0].score.stops.some((s) => s.id === pool && s.done === 1));
  // rename a section from code and a new one; back to the code's wording clears the edit
  await stop({ op: "save", id: "chapel", stop: { title: "Chapel in the pines", text: "Follow the sidewalk." } });
  await stop({ op: "save", id: pool, stop: { title: "Trading Post (open Saturdays)", text: "" } });
  let pub = (await play("")).body.stops;
  assert.strictEqual(pub.find((s) => s.id === "chapel").title, "Chapel in the pines");
  assert.strictEqual(pub.find((s) => s.id === pool).title, "Trading Post (open Saturdays)");
  const chapel = HUNTS.fasr.stops.find((s) => s.id === "chapel");
  await stop({ op: "save", id: "chapel", stop: { title: chapel.title, text: chapel.text } });
  assert.ok(!(await play("")).body.stops.find((s) => s.id === "chapel").edited);
  // taking a section out takes its questions out of the hunt and the score; bringing it back restores both
  await stop({ op: "remove", id: pool });
  assert.ok(!(await ids()).includes(pool));
  card = (await staff(["huntmaster_fasr"], "")).body.camps[0];
  assert.deepStrictEqual(card.removedStops, [{ id: pool, title: "Trading Post (open Saturdays)", questions: 1 }]);
  assert.deepStrictEqual(card.removed, []);
  assert.strictEqual(card.players[0].score.right, 0);
  assert.strictEqual((await q({ stop: pool, question: { type: "text", q: "Hello?" } })).status, 400);
  assert.strictEqual((await stop({ op: "save", id: pool, stop: { title: "x y" } })).status, 404);
  await stop({ op: "restore", id: pool });
  card = (await staff(["huntmaster_fasr"], "")).body.camps[0];
  assert.strictEqual(card.players[0].score.right, 1);
  assert.deepStrictEqual(card.removedStops, []);
  // a section from code can be taken out too
  await stop({ op: "remove", id: "staffcity" });
  assert.ok(!(await ids()).includes("staffcity"));
  assert.strictEqual((await stop({ op: "rename", id: pool })).status, 400);
});
