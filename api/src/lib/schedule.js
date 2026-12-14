"use strict";
// Campmaster scheduling: the units coming to camp, the weekends that need campmasters, and who has signed up for them.
//
// Weekends: { id, camp, start, end, title, eventId, primary, secondary }
//   start/end: YYYY-MM-DD. A weekend is made when a coordinator adds a unit (it covers the unit's dates, and grows if more
//   units overlap it) or marks a calendar event as needing campmasters. primary/secondary: null or { user, name, phone }.
// Units: { id, camp, weekendId, type, number, arrive, depart, campsite, youth, adults, leader, phone, email,
//          programs: { <area>: { youth, adult } }, buildings: [<building>], notes } (the Unit Check-In form's fields).
//
// Roles (see roles.js): coordinator / coordinator_<camp> (and camp admins) add units, mark events, assign campmasters.
// campmaster / campmaster_<camp> sign themselves up for a weekend as Primary or Secondary (held until a coordinator
// approves it), or drop it.
// The leader's phone and email are shown to coordinators, and to a campmaster only for a weekend they've signed up for.
const { randomUUID } = require("node:crypto");
const CAMPS = require("./camps");
const { principal, camps: rolesAt, reply, fail, text } = require("./roles");

// The back of the Flaming Arrow Unit Check-In form.
const PROGRAMS = [
  ["archery", "Archery Range"], ["rifle", "Rifle Range"], ["shotgun", "Shotgun Range"], ["cub", "Cub Range"],
  ["climbing", "Climbing & Rappelling"], ["lowcope", "Low COPE"], ["highcope", "High COPE"], ["boating", "Boating Area"],
  ["swimming", "Swimming Area"], ["fishing", "Fishing Area"], ["waterski", "Water Ski Area"], ["orienteering", "Orienteering Course"],
  ["geocaching", "Geocaching Course"],
];
const BUILDINGS = [
  ["wood", "Wood Hall"], ["saunders", "Saunders Hall"], ["staffcity", "Staff City"], ["lakeside", "Lakeside"],
  ["firstaid", "First Aid"], ["ecology", "Ecology"], ["woodkitchen", "Wood Hall With Kitchen"], ["jenkins", "Jenkins"],
];
const UNIT_TYPES = ["Troop", "Pack", "Crew", "Ship", "Post"];
// Campsites to pick from, by camp. Camps not listed type the campsite in.
const CAMPSITES = {
  fasr: ["Arapaho", "Blackfoot", "Cheyenne", "Dakota", "Fox", "Gossuite", "Hopi", "Baden Powell", "Beard", "Seton", "West", "Outpost Camp (#14)"],
};
const SLOTS = ["primary", "secondary"];
const MAX_UNITS = 2000, MAX_WEEKENDS = 600;
// Sign-up rules, per camp (a coordinator can change the limit): how many weekends one campmaster may hold at a time.
// Weekends starting within SOON_DAYS don't count, so last-minute gaps can always be filled.
const DEFAULT_LIMIT = 3, SOON_DAYS = 30;

const todayEastern = (now) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
const isDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const overlaps = (a, b) => a.start <= b.end && b.start <= a.end;
const count = (x) => { const n = Number(x); return Number.isInteger(n) && n >= 0 && n <= 999 ? n : null; };
function phoneOf(x) {
  let d = text(x, 30).replace(/\D/g, "");
  if (d.length === 11 && d[0] === "1") d = d.slice(1);
  return d.length === 10 ? "(" + d.slice(0, 3) + ") " + d.slice(3, 6) + "-" + d.slice(6) : null;
}

// Who is asking: the camps they coordinate and the camps where they're a campmaster. null if neither.
function scheduleUser(header) {
  const p = principal(header);
  if (!p) return null;
  const coordinate = rolesAt(p, "coordinator"), signup = rolesAt(p, "campmaster");
  return coordinate.length || signup.length ? { user: p.user, coordinate, signup } : null;
}

// Checks a unit from the coordinator's form. Returns { value } or { error }.
function cleanUnit(v, today) {
  v = v && typeof v === "object" ? v : {};
  const camp = text(v.camp, 8) || "fasr";
  if (!Object.hasOwn(CAMPS, camp)) return { error: "Pick a camp." };
  const type = text(v.type, 10);
  if (!UNIT_TYPES.includes(type)) return { error: "Pick the unit type." };
  const number = text(v.number, 10);
  if (!/^[0-9A-Za-z-]{1,10}$/.test(number)) return { error: "Enter the unit number." };
  const arrive = text(v.arrive, 10), depart = text(v.depart, 10);
  if (!isDate(arrive) || !isDate(depart)) return { error: "Pick the arrival and departure dates." };
  if (depart < arrive) return { error: "Departure is before arrival." };
  if (Date.parse(depart) - Date.parse(arrive) > 14 * 86400000) return { error: "A stay can be at most two weeks." };
  if (Number(arrive.slice(0, 4)) > Number(today.slice(0, 4)) + 2) return { error: "That date is too far ahead." };
  const youth = count(v.youth), adults = count(v.adults);
  if (youth === null || adults === null) return { error: "Enter the number of youth and adults (0 to 999)." };
  const leader = text(v.leader, 60);
  if (!leader) return { error: "Enter the leader's name." };
  const phone = text(v.phone, 30) ? phoneOf(v.phone) : "";
  if (phone === null) return { error: "Enter a 10-digit phone number for the leader, or leave it blank." };
  const email = text(v.email, 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "That email address doesn't look right." };
  const programs = {};
  const inPrograms = v.programs && typeof v.programs === "object" ? v.programs : {};
  for (const [id] of PROGRAMS) {
    const p = inPrograms[id];
    if (!p) continue;
    const y = count(p.youth || 0), a = count(p.adult || 0);
    if (y === null || a === null) return { error: "Program area numbers must be 0 to 999." };
    programs[id] = { youth: y, adult: a };
  }
  const buildings = Array.isArray(v.buildings) ? BUILDINGS.map(([id]) => id).filter((id) => v.buildings.includes(id)) : [];
  const campsite = text(v.campsite, 40);
  if (campsite && CAMPSITES[camp] && !CAMPSITES[camp].includes(campsite)) return { error: "Pick a campsite from the list." };
  return { value: { camp, type, number, arrive, depart, campsite, youth, adults, leader, phone, email, programs, buildings, notes: text(v.notes, 500) } };
}

// store: { units, weekends, profiles, settings } (tablestore.js); events(camp) -> { council: [], heartland: [] } (feeds.js)
// settings: one record per camp, { camp, limit }. Optional (defaults apply).
function createSchedule({ units, weekends, profiles, events, settings = null }, now = () => new Date()) {
  const read = async (s) => (await s.list()).map((r) => r.data);
  const today = () => todayEastern(now());
  const stamp = (o, who) => Object.assign(o, { updated: now().toISOString(), updatedBy: who.user });

  // A weekend with no units, no event and nobody signed up isn't needed any more.
  async function tidy(weekendId) {
    if (!weekendId) return;
    const w = (await read(weekends)).find((x) => x.id === weekendId);
    if (!w || w.eventId || w.primary || w.secondary) return;
    if ((await read(units)).some((u) => u.weekendId === weekendId)) return;
    await weekends.remove(weekendId);
  }
  // The weekend a unit's stay belongs to: one at that camp that overlaps it (grown to cover it), or a new one.
  async function weekendFor(camp, start, end, who) {
    const list = (await read(weekends)).filter((w) => w.camp === camp);
    const hit = list.find((w) => overlaps(w, { start, end }));
    if (hit) {
      if (start < hit.start || end > hit.end) await weekends.put(hit.id, stamp({ ...hit, start: start < hit.start ? start : hit.start, end: end > hit.end ? end : hit.end }, who));
      return hit.id;
    }
    if (list.length >= MAX_WEEKENDS) return null;
    const id = randomUUID();
    await weekends.put(id, stamp({ id, camp, start, end, title: "", eventId: "", primary: null, secondary: null }, who));
    return id;
  }
  const rules = async () => {
    const saved = settings ? Object.fromEntries((await read(settings)).map((r) => [r.camp, r])) : {};
    return Object.fromEntries(Object.keys(CAMPS).map((c) => [c, { limit: (saved[c] && saved[c].limit) || DEFAULT_LIMIT, soonDays: SOON_DAYS }]));
  };
  const soonCutoff = () => new Date(Date.parse(today()) + SOON_DAYS * 86400000).toISOString().slice(0, 10);
  // The weekends a campmaster holds (waiting or approved) that count toward the limit: not over, and not starting soon.
  const counted = (all, camp, user) => all.filter((w) => w.camp === camp && w.end >= today() && w.start > soonCutoff() && SLOTS.some((s) => w[s] && w[s].user === user)).length;
  const myProfile = async (camp, user) => (await read(profiles)).find((p) => (p.camp || "fasr") === camp && p.owner === user) || null;

  async function view(who) {
    const all = await read(weekends), us = await read(units), t = today();
    const recent = new Date(Date.parse(t) - 14 * 86400000).toISOString().slice(0, 10); // coordinators also see the last two weeks
    const camps = [...new Set([...who.coordinate, ...who.signup])];
    const list = all.filter((w) => camps.includes(w.camp) && w.end >= (who.coordinate.includes(w.camp) ? recent : t)).sort((a, b) => a.start.localeCompare(b.start));
    const shown = list.map((w) => {
      const coord = who.coordinate.includes(w.camp);
      // Working this weekend: signed up and approved. (A sign-up waiting for approval doesn't show the leader contacts yet.)
      const mine = SLOTS.some((s) => w[s] && w[s].user && w[s].user === who.user && !w[s].pending);
      const slot = (s) => (w[s] ? { name: w[s].name, phone: coord || mine ? w[s].phone : "", mine: !!w[s].user && w[s].user === who.user, pending: !!w[s].pending } : null);
      const own = us.filter((u) => u.weekendId === w.id).sort((a, b) => a.arrive.localeCompare(b.arrive) || a.number.localeCompare(b.number));
      return {
        id: w.id, camp: w.camp, start: w.start, end: w.end, title: w.title, eventId: w.eventId,
        primary: slot("primary"), secondary: slot("secondary"), canSignUp: who.signup.includes(w.camp) && w.end >= t,
        // Leader contacts: coordinators, and the campmasters working that weekend.
        units: own.map((u) => (coord || mine ? u : { id: u.id, type: u.type, number: u.number, arrive: u.arrive, depart: u.depart, campsite: u.campsite, youth: u.youth, adults: u.adults, programs: u.programs, buildings: u.buildings })),
      };
    });
    const people = (await read(profiles)).filter((p) => who.coordinate.includes(p.camp || "fasr")).map((p) => ({ id: p.id, camp: p.camp || "fasr", name: p.name, phone: p.phone, owner: p.owner || "" })).sort((a, b) => a.name.localeCompare(b.name));
    const me = {};
    for (const c of who.signup) { const p = await myProfile(c, who.user); me[c] = p ? { name: p.name, phone: p.phone } : null; }
    const campsites = [...new Set(us.filter((u) => who.coordinate.includes(u.camp) && u.campsite).map((u) => u.campsite))].sort();
    const held = Object.fromEntries(who.signup.map((c) => [c, counted(all, c, who.user)]));
    return reply(200, { me: { user: who.user, coordinate: who.coordinate, signup: who.signup, profiles: me, held }, rules: await rules(), programs: PROGRAMS, buildings: BUILDINGS, unitTypes: UNIT_TYPES, weekends: shown, people, campsites, campsiteList: CAMPSITES });
  }

  const coordinates = (who, camp) => who.coordinate.includes(camp);

  return {
    view,

    // Coordinator: add or change a unit. It joins (or starts) the weekend its stay falls in.
    async saveUnit(who, body) {
      const { value, error } = cleanUnit(body, today());
      if (error) return fail(400, error);
      if (!coordinates(who, value.camp)) return fail(403, "Your account is not set up to coordinate this camp.");
      const list = await read(units), old = body.id && list.find((u) => u.id === body.id);
      if (body.id && (!old || !coordinates(who, old.camp))) return fail(404, "That unit no longer exists. Reload the page.");
      if (!old && list.length >= MAX_UNITS) return fail(400, "The unit list is full. Remove old units first.");
      const weekendId = await weekendFor(value.camp, value.arrive, value.depart, who);
      if (!weekendId) return fail(400, "There are too many weekends. Remove old ones first.");
      const id = old ? old.id : randomUUID();
      await units.put(id, stamp({ id, ...value, weekendId }, who));
      if (old && old.weekendId !== weekendId) await tidy(old.weekendId);
      return view(who);
    },

    async removeUnit(who, body) {
      const u = (await read(units)).find((x) => x.id === (body && body.id));
      if (!u || !coordinates(who, u.camp)) return fail(404, "That unit was not found.");
      await units.remove(u.id);
      await tidy(u.weekendId);
      return view(who);
    },

    // Coordinator: an event on the camp's calendar needs campmasters. Its title and dates come from the calendar itself.
    async addEvent(who, body) {
      const camp = text(body && body.camp, 8) || "fasr", eventId = text(body && body.eventId, 120);
      if (!Object.hasOwn(CAMPS, camp) || !coordinates(who, camp)) return fail(403, "Your account is not set up to coordinate this camp.");
      const feed = await events(camp), all = [...(feed.council || []), ...(feed.heartland || [])];
      const ev = all.find((e) => e.id === eventId);
      if (!ev || !isDate(ev.start) || !isDate(ev.end)) return fail(404, "That event isn't on the camp's calendar any more.");
      const list = (await read(weekends)).filter((w) => w.camp === camp);
      if (list.some((w) => w.eventId === eventId)) return view(who);
      const hit = list.find((w) => !w.eventId && overlaps(w, ev));
      if (hit) {
        await weekends.put(hit.id, stamp({ ...hit, title: ev.title, eventId, start: ev.start < hit.start ? ev.start : hit.start, end: ev.end > hit.end ? ev.end : hit.end }, who));
      } else {
        if (list.length >= MAX_WEEKENDS) return fail(400, "There are too many weekends. Remove old ones first.");
        const id = randomUUID();
        await weekends.put(id, stamp({ id, camp, start: ev.start, end: ev.end, title: ev.title, eventId, primary: null, secondary: null }, who));
      }
      return view(who);
    },

    // Coordinator: undo "Needs campmasters" for an event. With units booked the weekend stays for them, without the event;
    // with none, the weekend goes (and any sign-ups on it).
    async removeEvent(who, body) {
      const camp = text(body && body.camp, 8) || "fasr", eventId = text(body && body.eventId, 120);
      if (!Object.hasOwn(CAMPS, camp) || !coordinates(who, camp)) return fail(403, "Your account is not set up to coordinate this camp.");
      const w = (await read(weekends)).find((x) => x.camp === camp && x.eventId === eventId);
      if (!w) return view(who);
      if ((await read(units)).some((u) => u.weekendId === w.id)) await weekends.put(w.id, stamp({ ...w, eventId: "", title: "" }, who));
      else await weekends.remove(w.id);
      return view(who);
    },

    // Coordinator: take a weekend off the schedule. Only once it has no units (remove or move them first).
    async removeWeekend(who, body) {
      const w = (await read(weekends)).find((x) => x.id === (body && body.id));
      if (!w || !coordinates(who, w.camp)) return fail(404, "That weekend was not found.");
      if ((await read(units)).some((u) => u.weekendId === w.id)) return fail(400, "This weekend still has units. Remove them first.");
      await weekends.remove(w.id);
      return view(who);
    },

    // Coordinator: put a saved campmaster in a slot, or clear it (personId empty).
    async assign(who, body) {
      const w = (await read(weekends)).find((x) => x.id === (body && body.weekendId)), slot = body && body.slot;
      if (!w || !coordinates(who, w.camp)) return fail(404, "That weekend was not found.");
      if (!SLOTS.includes(slot)) return fail(400, "Pick Primary or Secondary.");
      let person = null;
      if (body.personId) {
        const p = (await read(profiles)).find((x) => x.id === body.personId && (x.camp || "fasr") === w.camp);
        if (!p) return fail(404, "That campmaster was not found. Add them on the campmaster page first.");
        const other = SLOTS.find((s) => s !== slot);
        if (w[other] && ((p.owner && w[other].user === p.owner) || w[other].phone === p.phone)) return fail(400, p.name + " is already the " + other + " campmaster this weekend.");
        person = { user: p.owner || "", name: p.name, phone: p.phone };
      }
      await weekends.put(w.id, stamp({ ...w, [slot]: person }, who));
      return view(who);
    },

    // Coordinator: the sign-up limit for their camp (1 to 20 weekends at a time).
    async saveRules(who, body) {
      const camp = text(body && body.camp, 8) || "fasr", limit = Number(body && body.limit);
      if (!Object.hasOwn(CAMPS, camp) || !coordinates(who, camp)) return fail(403, "Your account is not set up to coordinate this camp.");
      if (!Number.isInteger(limit) || limit < 1 || limit > 20) return fail(400, "Pick a limit from 1 to 20.");
      if (!settings) return fail(503, "Settings can't be saved right now.");
      await settings.put(camp, stamp({ camp, limit }, who));
      return view(who);
    },

    // Coordinator: approve a campmaster's sign-up, or decline it (which frees the spot).
    async review(who, body) {
      const w = (await read(weekends)).find((x) => x.id === (body && body.weekendId)), slot = body && body.slot;
      if (!w || !coordinates(who, w.camp)) return fail(404, "That weekend was not found.");
      if (!SLOTS.includes(slot) || !w[slot] || !w[slot].pending) return fail(400, "There's no sign-up waiting there. Reload the page.");
      await weekends.put(w.id, stamp({ ...w, [slot]: body.approve ? { ...w[slot], pending: false } : null }, who));
      return view(who);
    },

    // Coordinator: add or update a campmaster they can assign (shared with the campmaster desk's saved people).
    // owner: the person's GitHub username, if they have one, so their own sign-ups match this record.
    async savePerson(who, body) {
      const camp = text(body.camp, 8) || "fasr";
      if (!Object.hasOwn(CAMPS, camp) || !coordinates(who, camp)) return fail(403, "Your account is not set up to coordinate this camp.");
      const name = text(body.name, 60), phone = phoneOf(body.phone), owner = text(body.owner, 40).replace(/^@/, "").toLowerCase();
      if (!name) return fail(400, "Enter a name.");
      if (!phone) return fail(400, "Enter a 10-digit phone number.");
      if (owner && !/^[a-z0-9-]{1,39}$/.test(owner)) return fail(400, "That GitHub username is not valid.");
      const list = (await read(profiles)).filter((p) => (p.camp || "fasr") === camp);
      const old = body.id ? list.find((p) => p.id === body.id) : null;
      if (body.id && !old) return fail(404, "That campmaster was not found. Reload the page.");
      const digits = (x) => String(x || "").replace(/\D/g, "");
      if (list.some((p) => p.id !== (old && old.id) && digits(p.phone) === digits(phone) && p.name.toLowerCase() === name.toLowerCase())) return fail(400, name + " is already on the list.");
      if (owner && list.some((p) => p.id !== (old && old.id) && p.owner === owner)) return fail(400, "That GitHub username is already on the list.");
      if (!old && (await read(profiles)).length >= 300) return fail(400, "The list is full. Remove someone first.");
      const id = old ? old.id : randomUUID();
      await profiles.put(id, { id, camp, name, phone, owner });
      return view(who);
    },

    async removePerson(who, body) {
      const p = (await read(profiles)).find((x) => x.id === (body && body.id));
      if (!p || !coordinates(who, p.camp || "fasr")) return fail(404, "That campmaster was not found.");
      await profiles.remove(p.id);
      return view(who);
    },

    // Campmaster: sign up for an open slot. Uses their saved name and phone, or the ones they send (which are then saved).
    async signUp(who, body) {
      const w = (await read(weekends)).find((x) => x.id === (body && body.weekendId)), slot = body && body.slot;
      if (!w || !who.signup.includes(w.camp)) return fail(404, "That weekend was not found.");
      if (!SLOTS.includes(slot)) return fail(400, "Pick Primary or Secondary.");
      if (w.end < today()) return fail(400, "That weekend is over.");
      if (w[slot] && w[slot].user !== who.user) return fail(409, "Someone has already taken that spot. Reload the page.");
      const other = SLOTS.find((s) => s !== slot);
      if (w[other] && w[other].user === who.user) return fail(400, "You're already the " + other + " campmaster this weekend.");
      // The limit: weekends further out than SOON_DAYS count; this one too, unless it starts soon (or they already hold it).
      const limit = (await rules())[w.camp].limit, all = await read(weekends);
      if (w.start > soonCutoff() && !(w[slot] && w[slot].user === who.user) && counted(all, w.camp, who.user) >= limit) {
        return fail(400, "You can hold up to " + limit + (limit === 1 ? " weekend" : " weekends") + " at a time. Weekends in the next " + SOON_DAYS + " days don't count, so you can still pick up one of those.");
      }
      let p = await myProfile(w.camp, who.user);
      if (!p) {
        const name = text(body.name, 60), phone = phoneOf(body.phone);
        if (!name || !phone) return fail(400, "Enter your name and a 10-digit phone number.");
        p = { id: randomUUID(), camp: w.camp, name, phone, owner: who.user };
        await profiles.put(p.id, p);
      }
      // Held for them, waiting for a coordinator to approve it.
      await weekends.put(w.id, stamp({ ...w, [slot]: { user: who.user, name: p.name, phone: p.phone, pending: true } }, who));
      return view(who);
    },

    async drop(who, body) {
      const w = (await read(weekends)).find((x) => x.id === (body && body.weekendId));
      if (!w || !who.signup.includes(w.camp)) return fail(404, "That weekend was not found.");
      const slot = SLOTS.find((s) => w[s] && w[s].user === who.user);
      if (!slot) return fail(400, "You're not signed up for that weekend.");
      await weekends.put(w.id, stamp({ ...w, [slot]: null }, who));
      return view(who);
    },

    // For the public campmaster list: who is on (approved) for a weekend that covers today.
    async onDuty(camp) {
      const t = today();
      return (await read(weekends)).filter((w) => w.camp === camp && w.start <= t && w.end >= t)
        .flatMap((w) => SLOTS.filter((s) => w[s] && !w[s].pending).map((s) => ({ name: w[s].name, phone: w[s].phone, starts: w.start, expires: w.end, role: s })));
    },
  };
}

// Routes a staff request. Kept apart from the Azure wrapper so it can be tested.
async function scheduleRequest(service, { method, action, principal: header, contentType, body }) {
  const who = scheduleUser(header);
  if (!who) return fail(403, "Your account does not have access to this page.");
  if (method === "GET") return action ? fail(404, "Not found.") : service.view(who);
  if (!/^application\/json\b/i.test(contentType || "")) return fail(415, "Send JSON.");
  const b = body && typeof body === "object" ? body : {};
  const routes = { unit: "saveUnit", "unit-delete": "removeUnit", event: "addEvent", "event-delete": "removeEvent", "weekend-delete": "removeWeekend", assign: "assign", signup: "signUp", drop: "drop", review: "review", rules: "saveRules", person: "savePerson", "person-delete": "removePerson" };
  return routes[action] ? service[routes[action]](who, b) : fail(404, "Not found.");
}

module.exports = { createSchedule, scheduleRequest, scheduleUser, cleanUnit, PROGRAMS, BUILDINGS, UNIT_TYPES, CAMPSITES, DEFAULT_LIMIT, SOON_DAYS };
