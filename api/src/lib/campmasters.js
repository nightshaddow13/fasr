"use strict";
// Campmaster listings. One record per campmaster and camp: { id, camp, name, phone, starts, expires, owner, updated, updatedBy }.
//   camp:    fasr, shsr, cs or cojb. Records saved before camps were added have none and count as fasr.
//   starts:  YYYY-MM-DD, the first day (Eastern) the listing shows. Older records may not have it.
//   expires: YYYY-MM-DD, the last day (Eastern) the listing shows on the home page.
//   owner:   account allowed to edit the record (GitHub username or Microsoft email), or "".
// Roles (see roles.js): a camp admin manages every listing at their camps (all camps for "campadmin");
// a campmaster manages only records they own (one per camp), at the camps their role covers.
// Saved people: { id, camp, name, phone, owner }, kept by camp admins so a person can be picked again instead of retyped.
// Saving a listing as a camp admin saves that person too (same camp, name and phone). store/profiles: { list(), put(key, obj), remove(key) } as in tablestore.js

const { randomUUID } = require("node:crypto");

const CAMPS = require("./camps");
const { principal, manageable, camps: rolesAt, accountOf } = require("./roles");
const MAX_RECORDS = 300;
const MAX_BULK = 50;
const reply = (status, body) => ({ status, body });
const fail = (status, error) => reply(status, { error });

const todayEastern = (now) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

// A signed-in GitHub user with any campmaster or camp admin role, or null.
// manage: camps they administer; post: camps where they may keep their own listing (includes the camps they manage).
function staffUser(header) {
  const p = principal(header);
  const post = rolesAt(p, "campmaster");
  return p && post.length ? { user: p.user, admin: p.admin, manage: manageable(p), post } : null;
}
const ALL = Object.keys(CAMPS);
// Plain { user, admin } objects (used in tests and by older callers) count as before: admin manages all, anyone posts anywhere.
const manageOf = (who) => who.manage || (who.admin ? ALL : []);
const postOf = (who) => who.post || ALL;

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
  const owner = accountOf(v.owner);
  if (owner === null) return { error: "Enter a GitHub username or the email of their Microsoft account." };
  return { value: { camp, name, phone: "(" + digits.slice(0, 3) + ") " + digits.slice(3, 6) + "-" + digits.slice(6), starts, expires, owner } };
}

const MAX_PROFILES = 300;
const digitsOf = (phone) => String(phone || "").replace(/\D/g, "");

// onDuty(camp): campmasters signed up (schedule.js) for a weekend covering today, added to the public list.
function createCampmasters(store, now = () => new Date(), profiles = null, onDuty = null) {
  const all = async () => (await store.list()).map((r) => Object.assign({}, r.data, { camp: campOf(r.data) })).sort((a, b) => a.name.localeCompare(b.name));
  const stamp = (record, who) => Object.assign(record, { updated: now().toISOString(), updatedBy: who.user });
  const allProfiles = async () => (profiles ? (await profiles.list()).map((r) => Object.assign({}, r.data, { camp: campOf(r.data) })).sort((a, b) => a.name.localeCompare(b.name)) : []);
  // Remember a person (a listing's name, phone and GitHub name) for the camp; the same camp, name and phone is one person.
  async function remember(value) {
    if (!profiles) return;
    const list = await allProfiles();
    const same = list.find((p) => p.camp === value.camp && p.name.toLowerCase() === value.name.toLowerCase() && digitsOf(p.phone) === digitsOf(value.phone));
    if (same) {
      if ((value.owner || "") !== (same.owner || "") && value.owner) await profiles.put(same.id, { ...same, owner: value.owner });
      return;
    }
    if (list.length >= MAX_PROFILES) return;
    const id = randomUUID();
    await profiles.put(id, { id, camp: value.camp, name: value.name, phone: value.phone, owner: value.owner || "" });
  }
  const view = async (who) => {
    const list = await all(), manage = manageOf(who);
    const saved = manage.length ? (await allProfiles()).filter((p) => manage.includes(p.camp)) : [];
    return reply(200, { me: { user: who.user, admin: !!who.admin, manage, post: postOf(who) }, campmasters: list.filter((c) => manage.includes(c.camp) || c.owner === who.user), saved });
  };
  const ownerTaken = (list, { owner, camp }, id) => owner && list.some((c) => c.owner === owner && c.camp === camp && c.id !== id);

  return {
    // Public: only listings that are current today, and only the fields the home page shows.
    async publicList(camp = "fasr") {
      if (!Object.hasOwn(CAMPS, camp)) return fail(404, "Unknown camp.");
      const today = todayEastern(now());
      const list = (await all()).filter((c) => c.camp === camp && (c.starts || "") <= today && c.expires >= today).map(({ name, phone, starts, expires }) => ({ name, phone, starts, expires }));
      // Signed-up campmasters first (Primary, then Secondary), unless they already have a listing.
      const duty = onDuty ? (await onDuty(camp)).sort((a, b) => a.role.localeCompare(b.role)).filter((d) => !list.some((c) => digitsOf(c.phone) === digitsOf(d.phone))) : [];
      return reply(200, { campmasters: [...duty.map(({ name, phone, starts, expires }) => ({ name, phone, starts, expires })), ...list] });
    },

    list: view,

    async save(who, body) {
      const list = await all();
      const wanted = (body && typeof body.camp === "string" && body.camp) || "fasr";
      const manager = manageOf(who).includes(wanted);
      if (Object.hasOwn(CAMPS, wanted) && !manager && !postOf(who).includes(wanted)) return fail(403, "Your account is not set up for this camp.");
      // A campmaster always writes their own record, whatever id or owner they send.
      const input = manager ? body : Object.assign({}, body, { owner: who.user });
      const { value, error } = clean(input, todayEastern(now()));
      if (error) return fail(400, error);
      let id;
      if (manager) {
        id = body && body.id;
        const old = id && list.find((c) => c.id === id);
        if (id && !old) return fail(404, "That listing no longer exists. Reload the page.");
        if (old && !manageOf(who).includes(old.camp)) return fail(403, "Your account is not set up for that listing's camp.");
      } else {
        const mine = list.find((c) => c.owner === who.user && c.camp === value.camp);
        id = mine && mine.id;
      }
      if (ownerTaken(list, value, id)) return fail(400, "That GitHub username already has a listing at this camp.");
      if (!id && list.length >= MAX_RECORDS) return fail(400, "The list is full. Remove old listings first.");
      id = id || randomUUID();
      await store.put(id, stamp(Object.assign({ id }, value), who));
      if (manager) await remember(value);
      return view(who);
    },

    // All lines are checked before any is saved.
    async bulk(who, body) {
      if (!manageOf(who).length) return fail(403, "Only an admin can add a list.");
      const entries = body && Array.isArray(body.entries) ? body.entries : [];
      if (!entries.length || entries.length > MAX_BULK) return fail(400, "Send 1 to " + MAX_BULK + " lines.");
      const list = await all();
      if (list.length + entries.length > MAX_RECORDS) return fail(400, "That would go over " + MAX_RECORDS + " listings.");
      const records = [];
      for (let i = 0; i < entries.length; i++) {
        const { value, error } = clean(entries[i], todayEastern(now()));
        if (!error && !manageOf(who).includes(value.camp)) return fail(403, "Line " + (i + 1) + ": your account is not set up for that camp. Nothing was added.");
        const taken = !error && (ownerTaken(list, value) || ownerTaken(records, value));
        if (error || taken) return fail(400, "Line " + (i + 1) + ": " + (error || "That GitHub username already has a listing at this camp.") + " Nothing was added.");
        records.push(Object.assign({ id: randomUUID() }, value));
      }
      for (const r of records) { await store.put(r.id, stamp(r, who)); await remember(r); }
      return view(who);
    },

    // Camp admins only, for the camps they manage: add or change a saved person without a date range.
    async saveProfile(who, body) {
      const v = body && typeof body === "object" ? body : {};
      const wanted = typeof v.camp === "string" && v.camp ? v.camp : "fasr";
      if (!manageOf(who).includes(wanted)) return fail(403, "Your account is not set up to manage saved people at this camp.");
      const probe = clean({ ...v, camp: wanted, starts: todayEastern(now()), expires: todayEastern(now()) }, todayEastern(now()));
      if (probe.error) return fail(400, probe.error);
      const { camp, name, phone, owner } = probe.value;
      const list = await allProfiles(), old = v.id && list.find((p) => p.id === v.id);
      if (v.id && (!old || !manageOf(who).includes(old.camp))) return fail(404, "That saved person was not found.");
      if (!old && list.length >= MAX_PROFILES) return fail(400, "The saved list is full. Remove someone first.");
      const id = old ? old.id : randomUUID();
      await profiles.put(id, { id, camp, name, phone, owner });
      return view(who);
    },

    async removeProfile(who, body) {
      const record = (await allProfiles()).find((p) => p.id === (body && body.id));
      if (!record || !manageOf(who).includes(record.camp)) return fail(404, "That saved person was not found.");
      await profiles.remove(record.id);
      return view(who);
    },

    async remove(who, body) {
      const record = (await all()).find((c) => c.id === (body && body.id));
      if (!record || (!manageOf(who).includes(record.camp) && record.owner !== who.user)) return fail(404, "That listing was not found.");
      await store.remove(record.id);
      return view(who);
    },
  };
}

// Routes a staff request. Kept here, away from the Azure wrapper, so it can be tested.
async function staffRequest(service, { method, action, principal, contentType, body }) {
  const who = staffUser(principal);
  if (!who) return fail(403, "Your account does not have access to this page.");
  if (method === "GET") return action ? fail(404, "Not found.") : service.list(who);
  // Requiring JSON stops other websites from posting with a signed-in user's cookie.
  if (!/^application\/json\b/i.test(contentType || "")) return fail(415, "Send JSON.");
  // Campmasters are now added by a coordinator, or by signing up for a weekend (schedule.js). Old listings can still be removed.
  if (!action || action === "bulk" || action === "profile" || action === "profile-delete") return fail(410, "Campmasters are added on the campmaster schedule now, or by signing up for a weekend.");
  if (action === "delete") return service.remove(who, body);
  return fail(404, "Not found.");
}

module.exports = { createCampmasters, staffRequest, staffUser, clean };
