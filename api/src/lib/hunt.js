"use strict";
// Camp scavenger hunts. Anyone can play: they give a name, get an easy secret key (like "otter-canoe-42"),
// and their answers save as they go. Name + key brings the progress back on any device.
// Hunt managers (role huntmaster or huntmaster_<camp>; camp admins too) see a scorecard, set the answer key,
// and mark written answers right or wrong.
//   Only pick-one and pick-any questions are scored, automatically against the key; the manager's mark always wins.
//   Written answers are collected for the manager to read but never count toward points.
const { principal, camps, fail, reply, text } = require("./roles");
// Written questions are never scored, so mark them that way for the players' page and the scorecard too.
const prepare = (hunt) => ({ ...hunt, stops: hunt.stops.map((s) => ({ ...s, questions: s.questions.map((q) => (q.type === "text" || q.type === "long" ? { ...q, unscored: true } : q)) })) });
const HUNTS = { fasr: prepare(require("./hunts/fasr")) };

const WORDS = ["acorn", "anchor", "antler", "arrow", "badger", "beacon", "beaver", "bison", "bobcat", "bugle", "cabin", "campfire", "canoe", "canyon", "cardinal", "cedar", "comet", "compass", "cougar", "coyote", "cricket", "cypress", "dolphin", "eagle", "ember", "falcon", "fern", "firefly", "flint", "fox", "gator", "geyser", "glacier", "heron", "hickory", "hiker", "island", "kayak", "lantern", "lizard", "magnolia", "manatee", "maple", "meadow", "moose", "otter", "owl", "paddle", "panther", "pelican", "pine", "pinecone", "prairie", "puma", "quail", "raccoon", "raven", "ridge", "river", "robin", "rocket", "sailboat", "sparrow", "spruce", "summit", "sunrise", "tadpole", "tent", "thunder", "tortoise", "trail", "trout", "turtle", "walrus", "willow", "wolf"];
const pick = (rand) => WORDS[Math.floor(rand() * WORDS.length)];

const clean = (s) => text(s, 200).toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const keyOf = (s) => text(s, 60).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const questions = (hunt) => hunt.stops.flatMap((s) => s.questions.map((q) => ({ ...q, stop: s.id })));
const scored = (q) => !q.unscored;

// The hunt as players see it: no answer key.
const publicHunt = (hunt) => ({ id: hunt.id, title: hunt.title, intro: hunt.intro, stops: hunt.stops });

// A pick-one question that became pick-any keeps its id, so a saved pick (or key entry) may still be a single number.
// Treat it as a one-item pick so it still shows and counts.
const asPicks = (q, v) => (q.type === "multi" && Number.isInteger(v) ? [v] : v);
function upgrade(hunt, answers) {
  const out = { ...(answers || {}) };
  for (const q of questions(hunt)) if (out[q.id] !== undefined) out[q.id] = asPicks(q, out[q.id]);
  return out;
}

// Checks one answer against its question. Returns undefined to clear it, null if it's not valid.
function answerFor(q, v) {
  if (v === null || v === undefined || v === "") return undefined;
  if (q.type === "choice") return Number.isInteger(v) && v >= 0 && v < q.options.length ? v : null;
  if (q.type === "multi") {
    v = asPicks(q, v);
    if (!Array.isArray(v)) return null;
    if (!v.length) return undefined;
    const set = [...new Set(v)].sort((a, b) => a - b);
    return set.every((i) => Number.isInteger(i) && i >= 0 && i < q.options.length) ? set : null;
  }
  const t = text(v, q.type === "long" ? 2000 : 500);
  return t || undefined;
}

// Right (true), wrong (false) or not scored yet (null) for one question.
function mark(q, given, key, grade) {
  if (given === undefined) return null;
  if (grade === true || grade === false) return grade;
  if (key === undefined || key === null) return null;
  if (q.type === "choice") return given === key;
  if (q.type === "multi") {
    given = asPicks(q, given);
    key = asPicks(q, key);
    return Array.isArray(key) && Array.isArray(given) && key.length === given.length && key.every((k, i) => k === given[i]);
  }
  const said = " " + clean(given) + " ";
  return Array.isArray(key) && key.some((k) => clean(k) && said.includes(" " + clean(k) + " ")) ? true : null;
}

function scorecard(hunt, player, key) {
  const qs = questions(hunt);
  const total = qs.filter(scored).length;
  let right = 0, wrong = 0, unmarked = 0, answered = 0;
  const marks = {};
  for (const q of qs) {
    const given = player.answers[q.id];
    if (given !== undefined) answered++;
    if (!scored(q)) continue;
    const m = mark(q, given, key[q.id], (player.grades || {})[q.id]);
    marks[q.id] = m;
    if (m === true) right++;
    else if (m === false) wrong++;
    else if (given !== undefined) unmarked++;
  }
  const stops = hunt.stops.map((s) => ({ id: s.id, done: s.questions.filter((q) => player.answers[q.id] !== undefined).length, of: s.questions.length }));
  return { right, wrong, unmarked, answered, questions: qs.length, total, marks, stops };
}

function createHunt({ players, keys }, now = () => new Date(), rand = Math.random) {
  const rowKey = (camp, key) => camp + "-" + key;
  const findPlayer = async (camp, name, key) => {
    const k = keyOf(key);
    if (!k) return null;
    const row = (await players.list()).find((r) => r.rowKey === rowKey(camp, k));
    if (!row || clean(row.data.name) !== clean(name)) return null;
    return HUNTS[camp] ? { ...row.data, answers: upgrade(HUNTS[camp], row.data.answers) } : row.data;
  };
  const answerKey = async (camp) => {
    const row = (await keys.list()).find((r) => r.rowKey === camp);
    return upgrade(HUNTS[camp], row ? row.data.answers : {});
  };

  return {
    // ---- players ----
    async hunt(camp) {
      return HUNTS[camp] ? reply(200, publicHunt(HUNTS[camp])) : fail(404, "There is no scavenger hunt at this camp yet.");
    },
    async start(camp, body) {
      if (!HUNTS[camp]) return fail(404, "There is no scavenger hunt at this camp yet.");
      const name = text(body && body.name, 60);
      if (clean(name).length < 2) return fail(400, "Enter your name (or your patrol or unit name).");
      const unit = text(body && body.unit, 60);
      const taken = new Set((await players.list()).map((r) => r.rowKey));
      let key = "";
      for (let i = 0; i < 50 && (!key || taken.has(rowKey(camp, key))); i++) key = pick(rand) + "-" + pick(rand) + "-" + (10 + Math.floor(rand() * 90));
      if (taken.has(rowKey(camp, key))) return fail(503, "Try again in a moment.");
      const at = now().toISOString();
      const player = { camp, key, name, unit, answers: {}, grades: {}, started: at, updated: at, finished: null };
      await players.put(rowKey(camp, key), player);
      return reply(200, { name, unit, key, answers: {}, finished: null });
    },
    async resume(camp, body) {
      const p = await findPlayer(camp, body && body.name, body && body.key);
      if (!p) return fail(404, "We couldn't find that name and key. Check the spelling of both.");
      return reply(200, { name: p.name, unit: p.unit, key: p.key, answers: p.answers, finished: p.finished });
    },
    // Saves some answers (only those sent). finish: true marks the hunt done; it can still be changed after.
    async save(camp, body) {
      const hunt = HUNTS[camp];
      if (!hunt) return fail(404, "There is no scavenger hunt at this camp yet.");
      const p = await findPlayer(camp, body && body.name, body && body.key);
      if (!p) return fail(404, "We couldn't find that name and key. Check the spelling of both.");
      const sent = body.answers && typeof body.answers === "object" ? body.answers : {};
      const byId = Object.fromEntries(questions(hunt).map((q) => [q.id, q]));
      for (const [id, v] of Object.entries(sent)) {
        const q = byId[id];
        if (!q) continue;
        const a = answerFor(q, v);
        if (a === null) return fail(400, "That answer doesn't fit the question.");
        if (JSON.stringify(a) !== JSON.stringify(p.answers[id])) delete p.grades[id]; // a changed answer needs marking again
        if (a === undefined) delete p.answers[id];
        else p.answers[id] = a;
      }
      p.updated = now().toISOString();
      if (body.finish === true && !p.finished) p.finished = p.updated;
      await players.put(rowKey(camp, p.key), p);
      return reply(200, { saved: p.updated, answers: p.answers, finished: p.finished });
    },

    // ---- managers ----
    async staff(who) {
      const mine = camps(who, "huntmaster").filter((c) => HUNTS[c]);
      const rows = await players.list();
      const out = [];
      for (const camp of mine) {
        const hunt = HUNTS[camp];
        const key = await answerKey(camp);
        const list = rows.filter((r) => r.data.camp === camp).map((r) => {
          const p = { ...r.data, answers: upgrade(hunt, r.data.answers) };
          return { key: p.key, name: p.name, unit: p.unit, started: p.started, updated: p.updated, finished: p.finished, answers: p.answers, grades: p.grades || {}, score: scorecard(hunt, p, key) };
        });
        list.sort((a, b) => b.score.right - a.score.right || b.score.answered - a.score.answered || a.updated.localeCompare(b.updated));
        out.push({ camp, hunt: publicHunt(hunt), key, players: list });
      }
      return reply(200, { camps: out });
    },
    // Sets the answer key: { camp, answers: { qid: index | [indexes] | ["accepted", "answers"] } }. Only the questions sent change.
    async setKey(who, body) {
      const camp = body && body.camp;
      if (!camps(who, "huntmaster").includes(camp) || !HUNTS[camp]) return fail(403, "You can't manage this camp's hunt.");
      const key = await answerKey(camp);
      const byId = Object.fromEntries(questions(HUNTS[camp]).map((q) => [q.id, q]));
      for (const [id, v] of Object.entries((body.answers && typeof body.answers === "object" && body.answers) || {})) {
        const q = byId[id];
        if (!q) continue;
        if (q.type === "text" || q.type === "long") {
          const list = (Array.isArray(v) ? v : String(v || "").split(/[,;\n]/)).map((s) => text(s, 120)).filter(Boolean).slice(0, 20);
          if (list.length) key[id] = list;
          else delete key[id];
          continue;
        }
        const a = answerFor(q, v);
        if (a === null) return fail(400, "That answer isn't one of the question's options.");
        if (a === undefined) delete key[id];
        else key[id] = a;
      }
      await keys.put(camp, { answers: key, updated: now().toISOString(), by: who.user });
      return reply(200, { key });
    },
    // Marks one written answer: { camp, key, id, ok: true | false | null (back to automatic) }.
    async grade(who, body) {
      const camp = body && body.camp;
      if (!camps(who, "huntmaster").includes(camp) || !HUNTS[camp]) return fail(403, "You can't manage this camp's hunt.");
      const row = (await players.list()).find((r) => r.rowKey === rowKey(camp, keyOf(body.key)));
      if (!row) return fail(404, "That player is gone.");
      const q = questions(HUNTS[camp]).find((x) => x.id === body.id);
      if (!q) return fail(400, "Unknown question.");
      if (q.unscored) return fail(400, "That question isn't scored.");
      const p = row.data;
      p.grades = p.grades || {};
      if (body.ok === true || body.ok === false) p.grades[body.id] = body.ok;
      else delete p.grades[body.id];
      await players.put(row.rowKey, p);
      return reply(200, { grades: p.grades });
    },
    async remove(who, body) {
      const camp = body && body.camp;
      if (!camps(who, "huntmaster").includes(camp)) return fail(403, "You can't manage this camp's hunt.");
      await players.remove(rowKey(camp, keyOf(body.key)));
      return reply(200, { removed: true });
    },
  };
}

// Public: GET /api/hunt/{camp}; POST /api/hunt/{camp}/{start|resume|save}. JSON only, so other sites can't post.
async function huntRequest(s, { method, camp, action, contentType, body }) {
  if (method === "GET") return action ? fail(404, "Not found.") : s.hunt(camp);
  if (!/^application\/json\b/i.test(contentType || "")) return fail(415, "Send JSON.");
  if (action === "start") return s.start(camp, body);
  if (action === "resume") return s.resume(camp, body);
  if (action === "save") return s.save(camp, body);
  return fail(404, "Not found.");
}

// Staff: GET /api/staff/hunt; POST /api/staff/hunt/{key|grade|delete}.
async function huntStaffRequest(s, { method, action, principal: header, contentType, body }) {
  const who = principal(header);
  if (!camps(who, "huntmaster").length) return fail(403, "Your account does not have access to this page.");
  if (method === "GET") return action ? fail(404, "Not found.") : s.staff(who);
  if (!/^application\/json\b/i.test(contentType || "")) return fail(415, "Send JSON.");
  if (action === "key") return s.setKey(who, body);
  if (action === "grade") return s.grade(who, body);
  if (action === "delete") return s.remove(who, body);
  return fail(404, "Not found.");
}

module.exports = { createHunt, huntRequest, huntStaffRequest, HUNTS, WORDS, scorecard, mark };
