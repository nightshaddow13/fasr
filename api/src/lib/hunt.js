"use strict";
// Camp scavenger hunts. Anyone can play: they give a name, get an easy secret key (like "otter-canoe-42"),
// and their answers save as they go. Name + key brings the progress back on any device.
// Hunt managers (role huntmaster or huntmaster_<camp>; camp admins too) see a scorecard, set the answer key,
// and mark written answers right or wrong.
//   Only pick-one and pick-any questions are scored, automatically against the key; the manager's mark always wins.
//   Written answers are collected for the manager to read but never count toward points.
// Managers can also edit questions and add new ones from the hunt manager. The questions in hunts/<camp>.js are the
// starting point; the edits are saved per camp in the "edits" store and laid over them every time the hunt is read:
//   { changed: { id: question }, added: [question + { stop, after }], removed: [id], replaced: { oldId: newId }, next,
//     stopsChanged: { id: { title, text } }, stopsAdded: [{ id, title, text, after }], stopsRemoved: [id], nextStop }
// Wording, links, extra options and scoring change in place. A change that would score old answers against the
// wrong options (fewer options, or a new type other than pick-one to pick-any) gives the question a new id once
// anyone has answered it or the key has it, as the ids in hunts/fasr.js do; the old version is set aside, not lost.
const { principal, camps, fail, reply, text } = require("./roles");
// Written questions are never scored, so mark them that way for the players' page and the scorecard too.
const prepare = (hunt) => ({ ...hunt, stops: hunt.stops.map((s) => ({ ...s, questions: s.questions.map((q) => (q.type === "text" || q.type === "long" ? { ...q, unscored: true } : q)) })) });
const BASE = { fasr: require("./hunts/fasr") };
const HUNTS = Object.fromEntries(Object.entries(BASE).map(([c, h]) => [c, prepare(h)])); // as written in code, before edits
const TYPES = ["choice", "multi", "text", "long"];
const picks = (t) => t === "choice" || t === "multi";

// A saved change can clear a field (null), such as a link taken off or options when a question becomes written.
const drop = (q) => Object.fromEntries(Object.entries(q).filter(([, v]) => v !== null && v !== false));
// The hunt with a camp's saved edits laid over the questions in code. keep: also keep questions and stops that were
// taken out (marked removed), for the editor's own checks and its list of things to bring back.
function build(base, ed, keep) {
  ed = ed || {};
  const changed = ed.changed || {}, removed = new Set(ed.removed || []);
  const stopChanged = ed.stopsChanged || {}, stopRemoved = new Set(ed.stopsRemoved || []);
  // Stops: the ones in code (with any new title or directions), then new ones, each after the stop it follows.
  const order = base.stops.map((s) => (stopChanged[s.id] ? drop({ ...s, ...stopChanged[s.id], edited: true }) : s));
  for (const a of ed.stopsAdded || []) {
    const { after, ...st } = a;
    const i = after ? order.findIndex((x) => x.id === after) : -1;
    order.splice(after && i < 0 ? order.length : i + 1, 0, { ...st, questions: [], added: true });
  }
  const stops = order.map((s) => {
    const list = s.questions.map((q) => (changed[q.id] ? drop({ ...q, ...changed[q.id], id: q.id, edited: true }) : q));
    for (const a of (ed.added || []).filter((x) => x.stop === s.id)) {
      const { stop, after, ...q } = a;
      const i = after ? list.findIndex((x) => x.id === after) : -1;
      list.splice(after && i < 0 ? list.length : i + 1, 0, { ...q, added: true });
    }
    return keep
      ? { ...s, questions: list.map((q) => (removed.has(q.id) ? { ...q, removed: true } : q)), ...(stopRemoved.has(s.id) ? { removed: true } : {}) }
      : { ...s, questions: list.filter((q) => !removed.has(q.id)) };
  });
  return prepare({ ...base, stops: keep ? stops : stops.filter((s) => !stopRemoved.has(s.id)) });
}

// Checks a stop (section) sent from the editor. Returns { stop } or { error }.
function stopDef(raw) {
  raw = raw && typeof raw === "object" ? raw : {};
  const title = text(raw.title, 80);
  if (title.length < 2) return { error: "Give the section a name." };
  const out = { title, text: text(raw.text, 1000) };
  return { stop: out };
}

// Checks a question sent from the editor. Returns { q } or { error }.
function questionDef(raw) {
  raw = raw && typeof raw === "object" ? raw : {};
  const type = raw.type;
  if (!TYPES.includes(type)) return { error: "Pick a question type." };
  const q = text(raw.q, 600);
  if (q.length < 3) return { error: "Write the question." };
  const out = { type, q };
  if (picks(type)) {
    const options = (Array.isArray(raw.options) ? raw.options : []).map((o) => text(o, 200)).filter(Boolean);
    if (options.length < 2) return { error: "Give the question at least two answer options." };
    if (options.length > 15) return { error: "A question can have up to 15 answer options." };
    out.options = options;
    if (raw.unscored === true) out.unscored = true;
  }
  const link = raw.link && typeof raw.link === "object" ? raw.link : null;
  const url = link ? text(link.url, 500) : "";
  if (url) {
    let ok = false;
    try { ok = new URL(url).protocol === "https:"; } catch (e) { /* not a web address */ }
    if (!ok) return { error: "The link has to be a full web address starting with https://." };
    out.link = { label: text(link.label, 80) || "More information", url };
  }
  return { q: out };
}

// True when a change would score saved answers against the wrong options.
function breaks(old, q) {
  if (old.type !== q.type) {
    const textual = (t) => t === "text" || t === "long";
    if (textual(old.type) && textual(q.type)) return false;
    if (old.type === "choice" && q.type === "multi") return q.options.length < old.options.length;
    return true;
  }
  return picks(q.type) && q.options.length < old.options.length;
}

const WORDS = ["acorn", "anchor", "antler", "arrow", "badger", "beacon", "beaver", "bison", "bobcat", "bugle", "cabin", "campfire", "canoe", "canyon", "cardinal", "cedar", "comet", "compass", "cougar", "coyote", "cricket", "cypress", "dolphin", "eagle", "ember", "falcon", "fern", "firefly", "flint", "fox", "gator", "geyser", "glacier", "heron", "hickory", "hiker", "island", "kayak", "lantern", "lizard", "magnolia", "manatee", "maple", "meadow", "moose", "otter", "owl", "paddle", "panther", "pelican", "pine", "pinecone", "prairie", "puma", "quail", "raccoon", "raven", "ridge", "river", "robin", "rocket", "sailboat", "sparrow", "spruce", "summit", "sunrise", "tadpole", "tent", "thunder", "tortoise", "trail", "trout", "turtle", "walrus", "willow", "wolf"];
const pick = (rand) => WORDS[Math.floor(rand() * WORDS.length)];

const clean = (s) => text(s, 200).toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const keyOf = (s) => text(s, 60).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const questions = (hunt) => hunt.stops.flatMap((s) => s.questions.map((q) => ({ ...q, stop: s.id })));
const scored = (q) => !q.unscored;

// Questions and stops taken out of the hunt, so the manager can bring them back. replacedBy: the edit that took its
// place. A question inside a stop that was taken out comes back with its stop, so it isn't listed on its own.
function removedList(base, ed) {
  const stops = build(base, ed, true).stops;
  const all = stops.filter((s) => !s.removed).flatMap((s) => s.questions.map((q) => ({ ...q, stop: s.id, stopTitle: s.title })));
  return (ed.removed || []).map((id) => all.find((q) => q.id === id)).filter(Boolean).map((q) => ({ id: q.id, q: q.q, stop: q.stop, stopTitle: q.stopTitle, replacedBy: (ed.replaced || {})[q.id] || null }));
}
function removedStops(base, ed) {
  return build(base, ed, true).stops.filter((s) => s.removed).map((s) => ({ id: s.id, title: s.title, questions: s.questions.filter((q) => !q.removed).length }));
}

// An in-memory store, for when no edits store is given (tests).
function memoryStore() {
  const map = new Map();
  return { list: async () => [...map].map(([rowKey, data]) => ({ rowKey, data: JSON.parse(JSON.stringify(data)) })), put: async (k, v) => void map.set(k, JSON.parse(JSON.stringify(v))), remove: async (k) => void map.delete(k) };
}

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

function createHunt({ players, keys, edits = memoryStore() }, now = () => new Date(), rand = Math.random) {
  const rowKey = (camp, key) => camp + "-" + key;
  const editsOf = async (camp) => {
    const row = (await edits.list()).find((r) => r.rowKey === camp);
    return row ? row.data : {};
  };
  // The hunt as it stands now, with the camp's edits. null if the camp has no hunt.
  const huntOf = async (camp) => (BASE[camp] ? build(BASE[camp], await editsOf(camp)) : null);
  const findPlayer = async (camp, name, key, hunt) => {
    const k = keyOf(key);
    if (!k) return null;
    const row = (await players.list()).find((r) => r.rowKey === rowKey(camp, k));
    if (!row || clean(row.data.name) !== clean(name)) return null;
    return hunt ? { ...row.data, answers: upgrade(hunt, row.data.answers) } : row.data;
  };
  const answerKey = async (camp, hunt) => {
    const row = (await keys.list()).find((r) => r.rowKey === camp);
    return upgrade(hunt, row ? row.data.answers : {});
  };

  return {
    // ---- players ----
    async hunt(camp) {
      const hunt = await huntOf(camp);
      return hunt ? reply(200, publicHunt(hunt)) : fail(404, "There is no scavenger hunt at this camp yet.");
    },
    async start(camp, body) {
      if (!BASE[camp]) return fail(404, "There is no scavenger hunt at this camp yet.");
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
      const p = await findPlayer(camp, body && body.name, body && body.key, await huntOf(camp));
      if (!p) return fail(404, "We couldn't find that name and key. Check the spelling of both.");
      return reply(200, { name: p.name, unit: p.unit, key: p.key, answers: p.answers, finished: p.finished });
    },
    // Saves some answers (only those sent). finish: true marks the hunt done; it can still be changed after.
    async save(camp, body) {
      const hunt = await huntOf(camp);
      if (!hunt) return fail(404, "There is no scavenger hunt at this camp yet.");
      const p = await findPlayer(camp, body && body.name, body && body.key, hunt);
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
      const mine = camps(who, "huntmaster").filter((c) => BASE[c]);
      const rows = await players.list();
      const out = [];
      for (const camp of mine) {
        const ed = await editsOf(camp);
        const hunt = build(BASE[camp], ed);
        const key = await answerKey(camp, hunt);
        const list = rows.filter((r) => r.data.camp === camp).map((r) => {
          const p = { ...r.data, answers: upgrade(hunt, r.data.answers) };
          return { key: p.key, name: p.name, unit: p.unit, started: p.started, updated: p.updated, finished: p.finished, answers: p.answers, grades: p.grades || {}, score: scorecard(hunt, p, key) };
        });
        list.sort((a, b) => b.score.right - a.score.right || b.score.answered - a.score.answered || a.updated.localeCompare(b.updated));
        out.push({ camp, hunt: publicHunt(hunt), key, players: list, removed: removedList(BASE[camp], ed), removedStops: removedStops(BASE[camp], ed) });
      }
      return reply(200, { camps: out });
    },
    // Sets the answer key: { camp, answers: { qid: index | [indexes] | ["accepted", "answers"] } }. Only the questions sent change.
    async setKey(who, body) {
      const camp = body && body.camp;
      if (!camps(who, "huntmaster").includes(camp) || !BASE[camp]) return fail(403, "You can't manage this camp's hunt.");
      const hunt = await huntOf(camp);
      const key = await answerKey(camp, hunt);
      const byId = Object.fromEntries(questions(hunt).map((q) => [q.id, q]));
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
      if (!camps(who, "huntmaster").includes(camp) || !BASE[camp]) return fail(403, "You can't manage this camp's hunt.");
      const row = (await players.list()).find((r) => r.rowKey === rowKey(camp, keyOf(body.key)));
      if (!row) return fail(404, "That player is gone.");
      const q = questions(await huntOf(camp)).find((x) => x.id === body.id);
      if (!q) return fail(400, "Unknown question.");
      if (q.unscored) return fail(400, "That question isn't scored.");
      const p = row.data;
      p.grades = p.grades || {};
      if (body.ok === true || body.ok === false) p.grades[body.id] = body.ok;
      else delete p.grades[body.id];
      await players.put(row.rowKey, p);
      return reply(200, { grades: p.grades });
    },
    // Edits the questions: { camp, op: "save", id?, stop, after?, question, answer? } adds a question (no id) after
    // the question `after` in that stop (none: at the start), or changes question `id`. `answer`, when sent, sets the
    // question's answer key entry in the same step (an option index, a list of them for pick-any, null for none).
    // op "remove" takes question `id` out of the hunt and "restore" brings it back; answers and its key entry are
    // kept either way.
    async question(who, body) {
      const camp = body && body.camp;
      if (!camps(who, "huntmaster").includes(camp) || !BASE[camp]) return fail(403, "You can't manage this camp's hunt.");
      const base = BASE[camp];
      const ed = await editsOf(camp);
      ed.changed = ed.changed || {}; ed.added = ed.added || []; ed.removed = ed.removed || []; ed.replaced = ed.replaced || {};
      const inCode = Object.fromEntries(questions(base).map((q) => [q.id, q]));
      const addedAt = (id) => ed.added.findIndex((a) => a.id === id);
      const exists = (id) => !!inCode[id] || addedAt(id) >= 0;
      const newId = () => {
        let n = ed.next || 1, id;
        do id = "c" + n++; while (exists(id));
        ed.next = n;
        return id;
      };
      const op = body.op;
      const id = typeof body.id === "string" ? body.id : "";
      let result = {}, setsAnswer = false, answer;
      if (op === "remove" || op === "restore") {
        if (!exists(id)) return fail(404, "That question is gone.");
        ed.removed = ed.removed.filter((x) => x !== id);
        if (op === "remove") ed.removed.push(id);
        else delete ed.replaced[id];
        result = { id };
      } else if (op === "save") {
        const def = questionDef(body.question);
        if (def.error) return fail(400, def.error);
        const q = def.q;
        // The answer comes with the question; only scored pick-one and pick-any questions have one.
        setsAnswer = body.answer !== undefined && picks(q.type) && !q.unscored;
        answer = setsAnswer ? answerFor(q, body.answer) : undefined;
        if (answer === null) return fail(400, "The right answer has to be one of the question's options.");
        if (!id) {
          const stop = build(base, ed, true).stops.find((s) => s.id === body.stop);
          if (!stop) return fail(400, "Pick the stop the question goes in.");
          if (stop.removed) return fail(400, "That section is taken out of the hunt. Bring it back first.");
          const after = typeof body.after === "string" && body.after ? body.after : null;
          if (after && !stop.questions.some((x) => x.id === after)) return fail(400, "That place in the stop is gone. Refresh and try again.");
          const nid = newId();
          ed.added.push({ id: nid, stop: stop.id, after, ...q });
          result = { id: nid };
        } else {
          if (!exists(id) || ed.removed.includes(id)) return fail(404, "That question is gone. Refresh and try again.");
          const old = build(base, ed, true).stops.flatMap((s) => s.questions).find((x) => x.id === id);
          let fresh = breaks(old, q);
          if (fresh) {
            const key = (await keys.list()).find((r) => r.rowKey === camp);
            // A key entry only matters if this save doesn't set a new answer anyway.
            const used = (!setsAnswer && key && key.data.answers && key.data.answers[id] !== undefined) || (await players.list()).some((r) => r.data.camp === camp && r.data.answers && r.data.answers[id] !== undefined);
            fresh = !!used;
          }
          if (fresh) {
            // A new id, in the same place; the old version is set aside with its answers and key entry.
            const stop = inCode[id] ? base.stops.find((s) => s.questions.some((x) => x.id === id)).id : ed.added[addedAt(id)].stop;
            const nid = newId();
            ed.added.push({ id: nid, stop, after: id, ...q });
            ed.removed.push(id);
            ed.replaced[id] = nid;
            result = { id: nid, replaced: id };
          } else {
            if (inCode[id]) {
              // Keep only what differs from the code, so later fixes in code to the rest still show.
              const c = {};
              for (const f of ["type", "q", "options", "link"]) if (JSON.stringify(q[f]) !== JSON.stringify(inCode[id][f])) c[f] = q[f] === undefined ? null : q[f];
              if (!!q.unscored !== !!inCode[id].unscored) c.unscored = !!q.unscored;
              if (Object.keys(c).length) ed.changed[id] = c;
              else delete ed.changed[id];
            } else {
              const a = ed.added[addedAt(id)];
              ed.added[addedAt(id)] = { id, stop: a.stop, after: a.after, ...q };
            }
            result = { id };
          }
        }
      } else return fail(400, "Unknown change.");
      ed.updated = now().toISOString();
      ed.by = who.user;
      await edits.put(camp, ed);
      if (op === "save" && setsAnswer) {
        const row = (await keys.list()).find((r) => r.rowKey === camp);
        const key = { ...((row && row.data.answers) || {}) };
        if (answer === undefined) delete key[result.id];
        else key[result.id] = answer;
        await keys.put(camp, { answers: key, updated: ed.updated, by: who.user });
        result.answer = answer === undefined ? null : answer;
      }
      return reply(200, result);
    },
    // Edits the stops (sections): { camp, op: "save", id?, after?, stop: { title, text } } adds a stop (no id) after
    // stop `after` (none: at the start) or changes stop `id`'s title and directions. op "remove" takes stop `id` out
    // of the hunt with its questions, and "restore" brings it back; answers and right answers are kept either way.
    async stop(who, body) {
      const camp = body && body.camp;
      if (!camps(who, "huntmaster").includes(camp) || !BASE[camp]) return fail(403, "You can't manage this camp's hunt.");
      const base = BASE[camp];
      const ed = await editsOf(camp);
      ed.stopsChanged = ed.stopsChanged || {}; ed.stopsAdded = ed.stopsAdded || []; ed.stopsRemoved = ed.stopsRemoved || [];
      const all = build(base, ed, true).stops;
      const id = typeof body.id === "string" ? body.id : "";
      const inCode = base.stops.find((s) => s.id === id);
      const addedAt = ed.stopsAdded.findIndex((s) => s.id === id);
      let result;
      if (body.op === "remove" || body.op === "restore") {
        if (!all.some((s) => s.id === id)) return fail(404, "That section is gone.");
        ed.stopsRemoved = ed.stopsRemoved.filter((x) => x !== id);
        if (body.op === "remove") ed.stopsRemoved.push(id);
        result = { id };
      } else if (body.op === "save") {
        const def = stopDef(body.stop);
        if (def.error) return fail(400, def.error);
        if (!id) {
          const after = typeof body.after === "string" && body.after ? body.after : null;
          if (after && !all.some((s) => s.id === after)) return fail(400, "That place in the hunt is gone. Refresh and try again.");
          let n = ed.nextStop || 1, nid;
          do nid = "s" + n++; while (all.some((s) => s.id === nid));
          ed.nextStop = n;
          ed.stopsAdded.push({ id: nid, after, ...def.stop });
          result = { id: nid };
        } else if (inCode) {
          if (ed.stopsRemoved.includes(id)) return fail(404, "That section is taken out of the hunt. Bring it back first.");
          const c = {};
          if (def.stop.title !== inCode.title) c.title = def.stop.title;
          if (def.stop.text !== (inCode.text || "")) c.text = def.stop.text || null;
          if (Object.keys(c).length) ed.stopsChanged[id] = c;
          else delete ed.stopsChanged[id];
          result = { id };
        } else if (addedAt >= 0) {
          if (ed.stopsRemoved.includes(id)) return fail(404, "That section is taken out of the hunt. Bring it back first.");
          ed.stopsAdded[addedAt] = { ...ed.stopsAdded[addedAt], ...def.stop };
          result = { id };
        } else return fail(404, "That section is gone. Refresh and try again.");
      } else return fail(400, "Unknown change.");
      ed.updated = now().toISOString();
      ed.by = who.user;
      await edits.put(camp, ed);
      return reply(200, result);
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

// Staff: GET /api/staff/hunt; POST /api/staff/hunt/{key|grade|delete|question|stop}.
async function huntStaffRequest(s, { method, action, principal: header, contentType, body }) {
  const who = principal(header);
  if (!camps(who, "huntmaster").length) return fail(403, "Your account does not have access to this page.");
  if (method === "GET") return action ? fail(404, "Not found.") : s.staff(who);
  if (!/^application\/json\b/i.test(contentType || "")) return fail(415, "Send JSON.");
  if (action === "key") return s.setKey(who, body);
  if (action === "grade") return s.grade(who, body);
  if (action === "delete") return s.remove(who, body);
  if (action === "question") return s.question(who, body);
  if (action === "stop") return s.stop(who, body);
  return fail(404, "Not found.");
}

module.exports = { createHunt, huntRequest, huntStaffRequest, HUNTS, WORDS, scorecard, mark, build, questionDef, breaks };
