"use strict";
// Trading post hours, one record per camp: { camp, week: { mon..sun: { open, close } | null }, special: [{ date, open, close, note }], note, updated, updatedBy }.
// Times are camp local time, "HH:MM" on a 24-hour clock. A day with no times is closed.
// A special day replaces the regular hours for that one date; with no times it is closed that day. Dates more than two weeks past are dropped (recent ones stay so an event in progress still counts them).
const CAMPS = require("./camps");
const { reply, fail, text, staffRoute, camps: rolesAt, has } = require("./roles");

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const time = (s) => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

const MAX_SPECIAL = 60;
const realDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s + "T12:00:00Z").toISOString().slice(0, 10) === s;
const addDays = (date, n) => new Date(Date.parse(date + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
// Today's date at camp (Eastern time), whatever time zone the server runs in.
const campToday = (now) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(now);

function clean(input, today = "0000-00-00") {
  const v = input && typeof input === "object" ? input : {};
  if (!Object.hasOwn(CAMPS, v.camp)) return { error: "Pick a camp." };
  const week = {};
  for (const day of DAYS) {
    const d = v.week && v.week[day];
    if (!d || (!d.open && !d.close)) { week[day] = null; continue; }
    if (!time(d.open) || !time(d.close)) return { error: "Enter both an opening and a closing time for each open day." };
    if (d.close <= d.open) return { error: "Closing time must be after opening time (" + day.toUpperCase() + ")." };
    week[day] = { open: d.open, close: d.close };
  }
  const byDate = new Map();
  for (const x of Array.isArray(v.special) ? v.special : []) {
    if (!x || typeof x !== "object") continue;
    if (!realDate(x.date)) return { error: "Enter a valid date for each special day." };
    if (x.date < addDays(today, -14)) continue; // long past
    if (x.date > addDays(today, 400)) return { error: "Special days can be at most a year ahead." };
    const entry = { date: x.date, open: "", close: "", note: text(x.note, 80) };
    if (x.open || x.close) {
      if (!time(x.open) || !time(x.close)) return { error: "Enter both an opening and a closing time for " + x.date + ", or leave both empty for closed." };
      if (x.close <= x.open) return { error: "Closing time must be after opening time (" + x.date + ")." };
      entry.open = x.open;
      entry.close = x.close;
    }
    byDate.set(x.date, entry);
  }
  if (byDate.size > MAX_SPECIAL) return { error: "At most " + MAX_SPECIAL + " special days." };
  const special = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  return { value: { camp: v.camp, week, special, note: text(v.note, 200) } };
}

function createHours(store, now = () => new Date()) {
  const all = async () => (await store.list()).map((r) => r.data);
  return {
    async publicGet(camp) {
      if (!Object.hasOwn(CAMPS, camp)) return fail(404, "Unknown camp.");
      const record = (await all()).find((r) => r.camp === camp);
      const today = campToday(now());
      return reply(200, record ? { week: record.week, special: (record.special || []).filter((x) => x.date >= addDays(today, -14)), note: record.note, updated: record.updated } : { week: null, special: [], note: "" });
    },
    // Only the camps this person may edit.
    async list(who) {
      const mine = rolesAt(who, "tradingpost");
      const today = campToday(now());
      return reply(200, { camps: mine, hours: (await all()).filter((r) => mine.includes(r.camp)).map((r) => ({ ...r, special: (r.special || []).filter((x) => x.date >= addDays(today, -14)) })) });
    },
    async save(who, body) {
      const { value, error } = clean(body, campToday(now()));
      if (error) return fail(400, error);
      if (!has(who, "tradingpost", value.camp)) return fail(403, "Your account is not set up for this camp.");
      await store.put(value.camp, Object.assign(value, { updated: now().toISOString(), updatedBy: who.user }));
      return this.list(who);
    },
  };
}

const staffRequest = (service, request) =>
  staffRoute({ get: (who) => service.list(who), post: (who, body) => service.save(who, body) }, request, "tradingpost");

module.exports = { createHours, staffRequest, clean, DAYS };
