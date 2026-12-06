"use strict";
// Trading post hours, one record per camp: { camp, week: { mon..sun: { open, close } | null }, note, updated, updatedBy }.
// Times are camp local time, "HH:MM" on a 24-hour clock. A day with no times is closed.
const CAMPS = require("./camps");
const { reply, fail, text, staffRoute, camps: rolesAt, has } = require("./roles");

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const time = (s) => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

function clean(input) {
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
  return { value: { camp: v.camp, week, note: text(v.note, 200) } };
}

function createHours(store, now = () => new Date()) {
  const all = async () => (await store.list()).map((r) => r.data);
  return {
    async publicGet(camp) {
      if (!Object.hasOwn(CAMPS, camp)) return fail(404, "Unknown camp.");
      const record = (await all()).find((r) => r.camp === camp);
      return reply(200, record ? { week: record.week, note: record.note, updated: record.updated } : { week: null, note: "" });
    },
    // Only the camps this person may edit.
    async list(who) {
      const mine = rolesAt(who, "tradingpost");
      return reply(200, { camps: mine, hours: (await all()).filter((r) => mine.includes(r.camp)) });
    },
    async save(who, body) {
      const { value, error } = clean(body);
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
