"use strict";
// Campmaster scheduling: the units coming to camp, the weekends that need campmasters, and who has signed up for them.
//
// Weekends: { id, camp, start, end, title, eventId, primary, secondary, attendance }
//   attendance: null, or { youth, adults, staff } set by a coordinator (e.g. for an event); otherwise the units' totals are used.
//   start/end: YYYY-MM-DD. A weekend is made when a coordinator adds a unit (it covers the unit's dates, and grows if more
//   units overlap it) or marks a calendar event as needing campmasters. primary/secondary: null or { user, name, phone }.
// Units: { id, camp, weekendId, type, number, arrive, depart, campsite, youth, adults, staff, leader, phone, email,
//          leader2, phone2, email2, programs: { <area>: { youth, adult } }, buildings: [<building>], notes } (the Unit Check-In
//          form's fields). type "Group" (a non-Scouting group) has a name instead of a number. Units imported from the
//          247scouting Ranger - Attending report (import247.js) also carry reservation (its number), section, district,
//          council, gender, kind, arriveTime, departTime and reserved (other reserved items); campsite can then list several.
//
// Roles (see roles.js): coordinator / coordinator_<camp> (and camp admins) add units, mark events, assign campmasters.
// campmaster / campmaster_<camp> sign themselves up for a weekend as Primary or Secondary (held until a coordinator
// approves it), or drop it.
// The leader's phone and email are shown to coordinators, and to a campmaster only for a weekend they've signed up for.
const { randomUUID, createHash } = require("node:crypto");
const CAMPS = require("./camps");
const { principal, camps: rolesAt, reply, fail, text, accountOf } = require("./roles");
const { parseReport } = require("./import247");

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
const UNIT_TYPES = ["Troop", "Pack", "Crew", "Ship", "Post", "Group"];
// Campsites to pick from, by camp. Camps not listed type the campsite in.
const CAMPSITES = {
  fasr: ["Arapaho", "Blackfoot", "Cheyenne", "Dakota", "Fox", "Gossuite", "Hopi", "Baden Powell", "Beard", "Seton", "West", "Outpost Camp (#14)", "Livingston", "Tad Stoler", "Erie Hammock Camping"],
};
const SLOTS = ["primary", "secondary"];
const IMPORT_KEYS = ["reservation", "section", "district", "council", "gender", "kind", "arriveTime", "departTime", "reserved"];
const unitName = (u) => (u.type === "Group" ? u.name : u.type + " " + u.number);
// Same unit: same camp and type, and the same number (or, for groups, name).
const sameUnit = (a, b) => a.camp === b.camp && a.type === b.type && (a.type === "Group" ? (a.name || "").toLowerCase() === (b.name || "").toLowerCase() : a.number.toLowerCase() === b.number.toLowerCase());
const MAX_UNITS = 2000, MAX_WEEKENDS = 600;
// Sign-up rules, per camp (a coordinator can change both): how many weekends one campmaster may hold at a time, so everyone
// gets a chance to volunteer; weekends starting within soonDays don't count, so last-minute gaps can always be filled.
const DEFAULT_LIMIT = 3, SOON_DAYS = 30;
const idOf = (endpoint) => createHash("sha256").update(endpoint).digest("hex").slice(0, 40);
const nice = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });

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
  const group = type === "Group", number = group ? "" : text(v.number, 10), name = text(v.name, 80);
  if (!group && !/^[0-9A-Za-z-]{1,10}$/.test(number)) return { error: "Enter the unit number." };
  if (group && !name) return { error: "Enter the group's name." };
  const arrive = text(v.arrive, 10), depart = text(v.depart, 10);
  if (!isDate(arrive) || !isDate(depart)) return { error: "Pick the arrival and departure dates." };
  if (depart < arrive) return { error: "Departure is before arrival." };
  if (Date.parse(depart) - Date.parse(arrive) > 14 * 86400000) return { error: "A stay can be at most two weeks." };
  if (Number(arrive.slice(0, 4)) > Number(today.slice(0, 4)) + 2) return { error: "That date is too far ahead." };
  const youth = count(v.youth), adults = count(v.adults), staff = count(v.staff || 0);
  if (youth === null || adults === null || staff === null) return { error: "Enter the number of youth, adults and staff (0 to 999)." };
  const leader = text(v.leader, 60);
  if (!leader) return { error: "Enter the leader's name." };
  const phone = text(v.phone, 30) ? phoneOf(v.phone) : "";
  if (phone === null) return { error: "Enter a 10-digit phone number for the leader, or leave it blank." };
  const email = text(v.email, 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "That email address doesn't look right." };
  // Secondary leader: all optional.
  const leader2 = text(v.leader2, 60);
  const phone2 = text(v.phone2, 30) ? phoneOf(v.phone2) : "";
  if (phone2 === null) return { error: "Enter a 10-digit phone number for the secondary leader, or leave it blank." };
  const email2 = text(v.email2, 120);
  if (email2 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email2)) return { error: "The secondary leader's email address doesn't look right." };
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
  // One campsite, or several (an imported group can book many), comma separated.
  const sites = text(v.campsite, 400).split(",").map((x) => x.trim()).filter(Boolean);
  if (CAMPSITES[camp] && sites.some((x) => !CAMPSITES[camp].includes(x))) return { error: "Pick a campsite from the list." };
  const campsite = [...new Set(sites)].join(", ");
  // From the reservation report; kept as they are when a coordinator edits the unit.
  const extra = {};
  for (const k of ["reservation", "section", "district", "council", "gender", "kind", "arriveTime", "departTime"]) { const x = text(v[k], 60); if (x) extra[k] = x; }
  if (Array.isArray(v.reserved)) extra.reserved = v.reserved.map((x) => text(x, 60)).filter(Boolean).slice(0, 40);
  return { value: { camp, type, number, name: group ? name : "", arrive, depart, campsite, youth, adults, staff, leader, phone, email, leader2, phone2, email2, programs, buildings, notes: text(v.notes, 500), ...extra } };
}

// store: { units, weekends, profiles, settings } (tablestore.js); events(camp) -> { council: [], heartland: [] } (feeds.js)
// settings: one record per camp, { camp, limit, soonDays }. Optional (defaults apply).
// devices: staff notification devices, { id, user, endpoint, keys, coordinator: [camps], shifts, created }:
//   coordinator: camps whose sign-ups this device is told about; shifts: camp alerts while the user is on an approved shift.
// send(subscription, payload, options): web push (push.js), or null.
function createSchedule({ units, weekends, profiles, events, settings = null, devices = null, send = null }, now = () => new Date()) {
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
    return Object.fromEntries(Object.keys(CAMPS).map((c) => [c, { limit: (saved[c] && saved[c].limit) || DEFAULT_LIMIT, soonDays: saved[c] && Number.isInteger(saved[c].soonDays) ? saved[c].soonDays : SOON_DAYS }]));
  };
  const soonCutoff = (days) => new Date(Date.parse(today()) + days * 86400000).toISOString().slice(0, 10);
  // The weekends a campmaster holds (waiting or approved) that count toward the limit: not over, and not starting soon.
  const counted = (all, camp, user, days) => all.filter((w) => w.camp === camp && w.end >= today() && w.start > soonCutoff(days) && SLOTS.some((s) => w[s] && w[s].user === user)).length;

  // Notifications to staff devices. Devices that have gone away are dropped.
  const allDevices = async () => (devices ? read(devices) : []);
  async function notify(list, title, body, url, tag) {
    if (!send || !list.length) return;
    const payload = JSON.stringify({ title, body, url, tag, level: "info" });
    await Promise.all(list.map(async (d) => {
      try { await send({ endpoint: d.endpoint, keys: d.keys }, payload, { TTL: 24 * 3600, urgency: "normal" }); }
      catch (e) { if (e && (e.statusCode === 404 || e.statusCode === 410)) await devices.remove(d.id); }
    }));
  }
  // Coordinators who asked to hear about sign-ups at this camp, and still coordinate it.
  const tellCoordinators = async (camp, body) => notify((await allDevices()).filter((d) => (d.coordinator || []).includes(camp)), "Campmaster sign-up", body, "/coordinator.html?camp=" + camp, "signup-" + camp);
  const tellCampmaster = async (user, title, body, camp) => notify((await allDevices()).filter((d) => d.user === user && d.shifts), title, body, "/campmaster.html?camp=" + camp, "shift-" + camp);
  // Attendance for a weekend: added up from its units, unless the coordinator has set it (for an event, say).
  function totalsOf(w, own) {
    const fromUnits = { youth: 0, adults: 0, staff: 0 };
    for (const u of own) { fromUnits.youth += u.youth; fromUnits.adults += u.adults; fromUnits.staff += u.staff || 0; }
    return w.attendance ? { ...w.attendance, adjusted: true, fromUnits } : { ...fromUnits, adjusted: false, fromUnits };
  }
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
      const own = us.filter((u) => u.weekendId === w.id).sort((a, b) => a.arrive.localeCompare(b.arrive) || unitName(a).localeCompare(unitName(b)));
      return {
        id: w.id, camp: w.camp, start: w.start, end: w.end, title: w.title, eventId: w.eventId,
        primary: slot("primary"), secondary: slot("secondary"), canSignUp: who.signup.includes(w.camp) && w.end >= t,
        // Leader contacts: coordinators, and the campmasters working that weekend.
        units: own.map((u) => (coord || mine ? u : { id: u.id, type: u.type, number: u.number, name: u.name || "", district: u.district || "", council: u.council || "", kind: u.kind || "", arrive: u.arrive, depart: u.depart, arriveTime: u.arriveTime || "", departTime: u.departTime || "", campsite: u.campsite, youth: u.youth, adults: u.adults, staff: u.staff || 0, programs: u.programs, buildings: u.buildings })),
        totals: totalsOf(w, own),
      };
    });
    const people = (await read(profiles)).filter((p) => who.coordinate.includes(p.camp || "fasr")).map((p) => ({ id: p.id, camp: p.camp || "fasr", name: p.name, phone: p.phone, owner: p.owner || "" })).sort((a, b) => a.name.localeCompare(b.name));
    const me = {};
    for (const c of who.signup) { const p = await myProfile(c, who.user); me[c] = p ? { name: p.name, phone: p.phone } : null; }
    const campsites = [...new Set(us.filter((u) => who.coordinate.includes(u.camp) && u.campsite).map((u) => u.campsite))].sort();
    const rulesNow = await rules();
    const held = Object.fromEntries(who.signup.map((c) => [c, counted(all, c, who.user, rulesNow[c].soonDays)]));
    return reply(200, { me: { user: who.user, coordinate: who.coordinate, signup: who.signup, profiles: me, held }, rules: rulesNow, push: !!send, programs: PROGRAMS, buildings: BUILDINGS, unitTypes: UNIT_TYPES, weekends: shown, people, campsites, campsiteList: CAMPSITES });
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
      // Keep what came from the reservation report when a coordinator edits an imported unit.
      if (old) for (const k of IMPORT_KEYS) if (old[k] !== undefined && value[k] === undefined) value[k] = old[k];
      // The same unit (type and number: a Troop and a Pack can share a number) can't be booked twice for overlapping dates,
      // unless both came from separate reservations in 247scouting.
      const twin = list.find((u) => u.id !== (old && old.id) && sameUnit(u, value) && !(u.reservation && value.reservation && u.reservation !== value.reservation) && overlaps({ start: u.arrive, end: u.depart }, { start: value.arrive, end: value.depart }));
      if (twin) return fail(409, unitName(value) + " is already booked " + nice(twin.arrive) + (twin.arrive === twin.depart ? "" : " – " + nice(twin.depart)) + ". Update that entry instead.");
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

    // Coordinator: bring in units from the 247scouting Ranger - Attending report (CSV). Without apply: true it only
    // returns what would change. One unit per reservation (two reservations for the same unit stay two units).
    //   - A reservation already imported is updated from the report (the report wins over edits made here).
    //   - A unit entered by hand with the same type and number (or group name) and overlapping dates takes the
    //     reservation's details instead of being added again.
    //   - An imported unit whose reservation is no longer in the report, and that arrives within the report's dates
    //     (from-to, the dates picked when exporting it), is removed: the reservation was cancelled.
    // Council events and nameless reservations are skipped (council events come from the calendar).
    // exclude: reservation numbers to leave alone this time (unticked in the preview).
    async importUnits(who, body) {
      const camp = text(body && body.camp, 8) || "fasr";
      if (!Object.hasOwn(CAMPS, camp) || !coordinates(who, camp)) return fail(403, "Your account is not set up to coordinate this camp.");
      const parsed = parseReport(body && body.csv);
      if (parsed.error) return fail(400, parsed.error);
      const t = today(), skipped = [...parsed.skipped], incoming = [];
      // Reservations the coordinator unticked in the preview: left exactly as they are this time (not added, updated or removed).
      const exclude = new Set((Array.isArray(body.exclude) ? body.exclude : []).map((x) => text(x, 12).toUpperCase()).filter(Boolean));
      for (const r of parsed.reservations) {
        const { value, error } = cleanUnit({ ...r, camp, staff: 0 }, t);
        if (error) skipped.push({ reservation: r.reservation, name: unitName(r), section: r.section, reason: error });
        else incoming.push(value);
      }
      const arrivals = incoming.map((u) => u.arrive).sort();
      const from = isDate(body.from) ? body.from : arrivals[0] || t, to = isDate(body.to) ? body.to : arrivals[arrivals.length - 1] || t;
      if (to < from) return fail(400, "The report's end date is before its start date.");
      const all = await read(units), here = all.filter((u) => u.camp === camp), claimed = new Set();
      const SAME = (a, b) => JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
      const plan = incoming.map((v) => {
        let old = here.find((u) => u.reservation === v.reservation), how = old ? "update" : "add";
        if (!old) {
          old = here.find((u) => !u.reservation && !claimed.has(u.id) && sameUnit(u, v) && overlaps({ start: u.arrive, end: u.depart }, { start: v.arrive, end: v.depart }));
          if (old) how = "match";
        }
        if (old) claimed.add(old.id);
        const changed = !old || how === "match" || Object.keys({ ...v, ...old }).some((k) => !["id", "weekendId", "updated", "updatedBy", "staff"].includes(k) && !SAME(v[k], old[k]));
        return { v, old, how, changed };
      });
      // Reservations in the file (even ones skipped above) are never treated as cancelled.
      const present = new Set([...parsed.reservations, ...parsed.skipped].map((r) => r.reservation).filter(Boolean));
      const gone = here.filter((u) => u.reservation && !present.has(u.reservation) && u.arrive >= from && u.arrive <= to);
      const brief = (u, how) => ({ reservation: u.reservation || "", name: unitName(u), arrive: u.arrive, depart: u.depart, campsite: u.campsite, section: u.section || "", how });
      const adds = plan.filter((p) => p.how === "add"), changes = plan.filter((p) => p.how !== "add" && p.changed);
      if (all.length - gone.length + adds.length > MAX_UNITS) return fail(400, "The unit list would be too long. Remove old units first.");
      const summary = {
        from, to,
        add: adds.map((p) => brief(p.v, "add")),
        update: changes.map((p) => ({ ...brief(p.v, p.how), was: p.how === "match" ? unitName(p.old) + " (entered by hand)" : "" })),
        unchanged: plan.length - adds.length - changes.length,
        remove: gone.map((u) => brief(u, "remove")),
        skipped,
      };
      if (!body.apply) return reply(200, { preview: summary });
      const kept = (code) => exclude.has(code);
      for (const p of plan) {
        if (!p.changed || kept(p.v.reservation)) continue;
        const weekendId = await weekendFor(camp, p.v.arrive, p.v.depart, who);
        if (!weekendId) return fail(400, "There are too many weekends. Remove old ones first.");
        const id = p.old ? p.old.id : randomUUID();
        await units.put(id, stamp({ id, ...p.v, staff: p.old ? p.old.staff || 0 : 0, weekendId }, who));
        if (p.old && p.old.weekendId !== weekendId) await tidy(p.old.weekendId);
      }
      for (const u of gone) { if (kept(u.reservation)) continue; await units.remove(u.id); await tidy(u.weekendId); }
      const res = await view(who);
      const n = (list) => list.filter((x) => !kept(x.reservation)).length;
      const excluded = [...summary.add, ...summary.update, ...summary.remove].length - n(summary.add) - n(summary.update) - n(summary.remove);
      res.body.imported = { added: n(summary.add), updated: n(summary.update), unchanged: summary.unchanged, removed: n(summary.remove), excluded, skipped: skipped.length };
      return res;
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

    // Coordinator: set the weekend's expected attendance (youth, adults, staff), or clear it to go back to the units' totals.
    async setAttendance(who, body) {
      const w = (await read(weekends)).find((x) => x.id === (body && body.weekendId));
      if (!w || !coordinates(who, w.camp)) return fail(404, "That weekend was not found.");
      if (body.clear) { await weekends.put(w.id, stamp({ ...w, attendance: null }, who)); return view(who); }
      const big = (x) => { const n = Number(x || 0); return Number.isInteger(n) && n >= 0 && n <= 9999 ? n : null; };
      const youth = big(body.youth), adults = big(body.adults), staff = big(body.staff);
      if (youth === null || adults === null || staff === null) return fail(400, "Enter whole numbers from 0 to 9999.");
      await weekends.put(w.id, stamp({ ...w, attendance: { youth, adults, staff } }, who));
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

    // Coordinator: the sign-up rules for their camp: the limit (1 to 20 weekends at a time) and how many days ahead are exempt (0 to 120).
    async saveRules(who, body) {
      const camp = text(body && body.camp, 8) || "fasr", limit = Number(body && body.limit);
      if (!Object.hasOwn(CAMPS, camp) || !coordinates(who, camp)) return fail(403, "Your account is not set up to coordinate this camp.");
      const soonDays = body.soonDays === undefined ? (await rules())[camp].soonDays : Number(body.soonDays); // leave it as it is if not sent
      if (!Number.isInteger(limit) || limit < 1 || limit > 20) return fail(400, "Pick a limit from 1 to 20.");
      if (!Number.isInteger(soonDays) || soonDays < 0 || soonDays > 120) return fail(400, "Pick 0 to 120 days.");
      if (!settings) return fail(503, "Settings can't be saved right now.");
      await settings.put(camp, stamp({ camp, limit, soonDays }, who));
      return view(who);
    },

    // Staff notifications on this device: coordinator: camps to hear about sign-ups at; shifts: camp alerts while on an approved shift.
    // Both off removes the device.
    async notifyOn(who, body) {
      if (!devices) return fail(503, "Notifications can't be saved right now.");
      const sub = body && body.subscription && typeof body.subscription === "object" ? body.subscription : {};
      const { endpoint } = sub, keys = sub.keys || {};
      if (typeof endpoint !== "string" || endpoint.length > 600 || !/^https:\/\//.test(endpoint)) return fail(400, "That subscription is not valid.");
      if (typeof keys.p256dh !== "string" || typeof keys.auth !== "string" || keys.p256dh.length > 200 || keys.auth.length > 100) return fail(400, "That subscription is not valid.");
      const camps = Array.isArray(body.coordinator) ? body.coordinator.filter((c) => typeof c === "string") : [];
      if (camps.some((c) => !coordinates(who, c))) return fail(403, "Your account is not set up to coordinate that camp.");
      const shifts = !!body.shifts;
      if (shifts && !who.signup.length) return fail(403, "Your account is not set up as a campmaster.");
      const id = idOf(endpoint), old = (await allDevices()).find((d) => d.id === id);
      if (!camps.length && !shifts) { if (old) await devices.remove(id); return reply(200, { coordinator: [], shifts: false }); }
      if (!old && (await allDevices()).length >= 500) return fail(503, "Notifications are full right now.");
      await devices.put(id, { id, user: who.user, endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth }, coordinator: [...new Set(camps)], shifts, created: (old && old.created) || now().toISOString() });
      return reply(200, { coordinator: [...new Set(camps)], shifts });
    },

    // What this device is set to (for the toggles).
    async notifyMine(who, body) {
      const d = body && typeof body.endpoint === "string" ? (await allDevices()).find((x) => x.id === idOf(body.endpoint) && x.user === who.user) : null;
      return reply(200, d ? { coordinator: d.coordinator || [], shifts: !!d.shifts } : { coordinator: [], shifts: false });
    },

    // For camp alerts (alerts.js): devices of campmasters on an approved shift covering today, at this camp ("all": any camp).
    async dutyDevices(camp) {
      const t = today(), on = new Set();
      for (const w of await read(weekends)) {
        if ((camp !== "all" && w.camp !== camp) || w.start > t || w.end < t) continue;
        for (const s of SLOTS) if (w[s] && w[s].user && !w[s].pending) on.add(w[s].user);
      }
      return on.size ? (await allDevices()).filter((d) => d.shifts && on.has(d.user)).map(({ id, endpoint, keys }) => ({ id, endpoint, keys })) : [];
    },
    async deviceGone(id) { if (devices) await devices.remove(id); },

    // Coordinator: approve a campmaster's sign-up, or decline it (which frees the spot).
    async review(who, body) {
      const w = (await read(weekends)).find((x) => x.id === (body && body.weekendId)), slot = body && body.slot;
      if (!w || !coordinates(who, w.camp)) return fail(404, "That weekend was not found.");
      if (!SLOTS.includes(slot) || !w[slot] || !w[slot].pending) return fail(400, "There's no sign-up waiting there. Reload the page.");
      await weekends.put(w.id, stamp({ ...w, [slot]: body.approve ? { ...w[slot], pending: false } : null }, who));
      const when = nice(w.start) + (w.start === w.end ? "" : " – " + nice(w.end)), role = slot === "primary" ? "Primary" : "Secondary";
      if (w[slot].user) await tellCampmaster(w[slot].user, body.approve ? "Sign-up approved" : "Sign-up declined", body.approve ? "You're the " + role + " campmaster for " + when + "." : "Your sign-up for " + when + " wasn't approved. The spot is open again.", w.camp);
      return view(who);
    },

    // Coordinator: add or update a campmaster they can assign (shared with the campmaster desk's saved people).
    // owner: the account they sign in with (GitHub username or Microsoft email), if any, so their own sign-ups match this record.
    async savePerson(who, body) {
      const camp = text(body.camp, 8) || "fasr";
      if (!Object.hasOwn(CAMPS, camp) || !coordinates(who, camp)) return fail(403, "Your account is not set up to coordinate this camp.");
      const name = text(body.name, 60), phone = phoneOf(body.phone), owner = accountOf(body.owner);
      if (!name) return fail(400, "Enter a name.");
      if (!phone) return fail(400, "Enter a 10-digit phone number.");
      if (owner === null) return fail(400, "Enter a GitHub username or the email of their Microsoft account.");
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
      const { limit, soonDays } = (await rules())[w.camp], all = await read(weekends);
      if (w.start > soonCutoff(soonDays) && !(w[slot] && w[slot].user === who.user) && counted(all, w.camp, who.user, soonDays) >= limit) {
        return fail(400, "To give everyone a chance to volunteer, you can hold up to " + limit + (limit === 1 ? " weekend" : " weekends") + " at a time." + (soonDays ? " Weekends in the next " + soonDays + " days don't count, so you can still pick up one of those." : ""));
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
      await tellCoordinators(w.camp, p.name + " signed up as " + (slot === "primary" ? "Primary" : "Secondary") + " campmaster for " + nice(w.start) + (w.start === w.end ? "" : " – " + nice(w.end)) + (w.title ? " (" + w.title + ")" : "") + ". Tap to approve or decline.");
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
  const routes = { unit: "saveUnit", "unit-delete": "removeUnit", event: "addEvent", "event-delete": "removeEvent", "weekend-delete": "removeWeekend", assign: "assign", signup: "signUp", drop: "drop", review: "review", attendance: "setAttendance", rules: "saveRules", notify: "notifyOn", "notify-mine": "notifyMine", person: "savePerson", "person-delete": "removePerson", import: "importUnits" };
  return routes[action] ? service[routes[action]](who, b) : fail(404, "Not found.");
}

module.exports = { createSchedule, scheduleRequest, scheduleUser, cleanUnit, PROGRAMS, BUILDINGS, UNIT_TYPES, CAMPSITES, DEFAULT_LIMIT, SOON_DAYS };
