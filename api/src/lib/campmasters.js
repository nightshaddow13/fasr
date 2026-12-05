"use strict";
// Campmaster listings. One record per campmaster and camp: { id, camp, name, phone, starts, expires, owner, updated, updatedBy }.
//   camp:    fasr, shsr, cs or cojb. Records saved before camps were added have none and count as fasr.
//   starts:  YYYY-MM-DD, the first day (Eastern) the listing shows. Older records may not have it.
//   expires: YYYY-MM-DD, the last day (Eastern) the listing shows on the home page.
//   owner:   GitHub username allowed to edit the record, or "".
// Roles: "campadmin" manages everyone; "campmaster" manages only records they own (one per camp).
// store: { list(), put(key, obj), remove(key) } as in tablestore.js

const { randomUUID } = require("node:crypto");

const CAMPS = require("./camps");
const MAX_RECORDS = 300;
const MAX_BULK = 50;
const reply = (status, body) => ({ status, body });
const fail = (status, error) => reply(status, { error });

const todayEastern = (now) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

// Reads the header Static Web Apps adds for a signed-in user. Returns null unless it is a GitHub staff member.
function staffUser(header) {
  try {
    const p = JSON.parse(Buffer.from(header, "base64").toString("utf8"));
    const roles = Array.isArray(p.userRoles) ? p.userRoles : [];
    const admin = roles.includes("campadmin");
    if (p.identityProvider !== "github" || !p.userDetails || !(admin || roles.includes("campmaster"))) return null;
    return { user: String(p.userDetails).toLowerCase(), admin };
  } catch (e) {
    return null;
  }
}

const campOf = (record) => record.camp || "fasr";
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;

// Returns { value } or { error }.
function clean(input, today) {
  const v = input && typeof input === "object" ? input : {};
  const text = (x) => (typeof x === "string" ? x.replace(/[\u0000-\u001f\u007f]/g, " ").trim() : "");
  const camp = text(v.camp) || "fasr";
  if (!Object.hasOwn(CAMPS, camp)) return { error: "Pick a camp." };
  const name = text(v.name);
  if (!name || name.length > 60) return { error: "Enter a name (60 characters or fewer)." };
  let digits = text(v.phone).replace(/\D/g, "");
  if (digits.length === 11 && digits[0] === "1") digits = digits.slice(1);
  if (digits.length !== 10) return { error: "Enter a 10-digit phone number." };
  const starts = text(v.starts) || today;
  if (!isDate(starts)) return { error: "Pick a start date." };
  const expires = text(v.expires);
  if (!isDate(expires)) return { error: "Pick an end date." };
  if (expires < starts) return { error: "The end date is before the start date." };
  if (expires < today) return { error: "The end date is in the past." };
  if (Number(expires.slice(0, 4)) > Number(today.slice(0, 4)) + 2) return { error: "The end date is too far ahead." };
  const owner = text(v.owner).replace(/^@/, "").toLowerCase();
  if (owner && !/^[a-z0-9-]{1,39}$/.test(owner)) return { error: "That GitHub username is not valid." };
  return { value: { camp, name, phone: "(" + digits.slice(0, 3) + ") " + digits.slice(3, 6) + "-" + digits.slice(6), starts, expires, owner } };
}

function createCampmasters(store, now = () => new Date()) {
  const all = async () => (await store.list()).map((r) => Object.assign({}, r.data, { camp: campOf(r.data) })).sort((a, b) => a.name.localeCompare(b.name));
  const stamp = (record, who) => Object.assign(record, { updated: now().toISOString(), updatedBy: who.user });
  const view = async (who) => {
    const list = await all();
    return reply(200, { me: who, campmasters: who.admin ? list : list.filter((c) => c.owner === who.user) });
  };
  const ownerTaken = (list, { owner, camp }, id) => owner && list.some((c) => c.owner === owner && c.camp === camp && c.id !== id);

  return {
    // Public: only listings that are current today, and only the fields the home page shows.
    async publicList(camp = "fasr") {
      if (!Object.hasOwn(CAMPS, camp)) return fail(404, "Unknown camp.");
      const today = todayEastern(now());
      const list = (await all()).filter((c) => c.camp === camp && (c.starts || "") <= today && c.expires >= today);
      return reply(200, { campmasters: list.map(({ name, phone, starts, expires }) => ({ name, phone, starts, expires })) });
    },

    list: view,

    async save(who, body) {
      const list = await all();
      // A campmaster always writes their own record, whatever id or owner they send.
      const input = who.admin ? body : Object.assign({}, body, { owner: who.user });
      const { value, error } = clean(input, todayEastern(now()));
      if (error) return fail(400, error);
      let id;
      if (who.admin) {
        id = body && body.id;
        if (id && !list.some((c) => c.id === id)) return fail(404, "That listing no longer exists. Reload the page.");
      } else {
        const mine = list.find((c) => c.owner === who.user && c.camp === value.camp);
        id = mine && mine.id;
      }
      if (ownerTaken(list, value, id)) return fail(400, "That GitHub username already has a listing at this camp.");
      if (!id && list.length >= MAX_RECORDS) return fail(400, "The list is full. Remove old listings first.");
      id = id || randomUUID();
      await store.put(id, stamp(Object.assign({ id }, value), who));
      return view(who);
    },

    // All lines are checked before any is saved.
    async bulk(who, body) {
      if (!who.admin) return fail(403, "Only an admin can add a list.");
      const entries = body && Array.isArray(body.entries) ? body.entries : [];
      if (!entries.length || entries.length > MAX_BULK) return fail(400, "Send 1 to " + MAX_BULK + " lines.");
      const list = await all();
      if (list.length + entries.length > MAX_RECORDS) return fail(400, "That would go over " + MAX_RECORDS + " listings.");
      const records = [];
      for (let i = 0; i < entries.length; i++) {
        const { value, error } = clean(entries[i], todayEastern(now()));
        const taken = !error && (ownerTaken(list, value) || ownerTaken(records, value));
        if (error || taken) return fail(400, "Line " + (i + 1) + ": " + (error || "That GitHub username already has a listing at this camp.") + " Nothing was added.");
        records.push(Object.assign({ id: randomUUID() }, value));
      }
      for (const r of records) await store.put(r.id, stamp(r, who));
      return view(who);
    },

    async remove(who, body) {
      const record = (await all()).find((c) => c.id === (body && body.id));
      if (!record || (!who.admin && record.owner !== who.user)) return fail(404, "That listing was not found.");
      await store.remove(record.id);
      return view(who);
    },
  };
}

// Routes a staff request. Kept here, away from the Azure wrapper, so it can be tested.
async function staffRequest(service, { method, action, principal, contentType, body }) {
  const who = staffUser(principal);
  if (!who) return fail(403, "Campmaster sign-in required.");
  if (method === "GET") return action ? fail(404, "Not found.") : service.list(who);
  // Requiring JSON stops other websites from posting with a signed-in user's cookie.
  if (!/^application\/json\b/i.test(contentType || "")) return fail(415, "Send JSON.");
  if (!action) return service.save(who, body);
  if (action === "bulk") return service.bulk(who, body);
  if (action === "delete") return service.remove(who, body);
  return fail(404, "Not found.");
}

module.exports = { createCampmasters, staffRequest, staffUser, clean };
