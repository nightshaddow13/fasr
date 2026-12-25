"use strict";
// Staff alerts for a camp (or every camp), shown on the site and optionally pushed to phones.
//   alert:        { id, camp ("all" or a camp id), level ("info" | "warning"), message, created, expires, createdBy, push }
//   subscription: { id, endpoint, keys: { p256dh, auth }, follows: { <camp id>: "YYYY-MM-DD" }, created }  (one per phone browser)
//     follows: each camp the phone follows, and the last day (Eastern) it should get that camp's alerts. Alerts for "all" camps go to
//     every phone that still follows at least one camp. Phones whose dates have all passed are dropped.
// Sending: campadmin sends to any camp or "all"; campadmin_<camp> only to their camp (see roles.js).
// Push needs VAPID keys (see docs/SETUP.md); without them alerts still show on the site.
const { randomUUID, createHash } = require("node:crypto");
const CAMPS = require("./camps");
const { reply, fail, text, staffRoute, manageable, manages } = require("./roles");

const MAX_ACTIVE = 20;
const MAX_SUBSCRIBERS = 5000;
const KINDS = ["forecast", "lightning"];
// Storm monitor notices posted before they carried a kind are recognized by who posted them and what they say.
const kindOf = (a) => a.kind || (a.createdBy === "storm monitor" ? (/^Thunderstorms in the forecast/.test(a.message) ? "forecast" : /^Lightning alert/.test(a.message) ? "lightning" : "") : "");
const LEVELS = ["info", "warning"];
const KEEP_MS = 7 * 24 * 3600000; // expired alerts are kept a week for the admin's history
const MAX_FOLLOW_DAYS = 400;
const todayEastern = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const isDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s + "T12:00:00Z").toISOString().slice(0, 10) === s;
const idOf = (endpoint) => createHash("sha256").update(endpoint).digest("hex").slice(0, 40);

// onDuty (optional): { list(camp) -> [{ id, endpoint, keys }], gone(id) }: devices of campmasters on an approved shift at
// the camp right now (schedule.js). They get the camp's alerts too, whether or not they follow the camp.
function createAlerts({ alerts, subs, send, now = () => new Date(), onDuty = null }) {
  const testSent = new Map(); // developer tests: when each phone last got one
  const allAlerts = async () => (await alerts.list()).map((r) => r.data);
  const active = (a) => Date.parse(a.expires) > now().getTime();
  // Phones that still follow something; the rest are removed.
  const liveSubs = async () => {
    const today = todayEastern(now()), out = [];
    for (const { data } of await subs.list()) {
      if (Object.values(data.follows || {}).some((d) => d >= today)) out.push(data);
      else await subs.remove(data.id);
    }
    return out;
  };
  const view = async (who) => {
    const mine = manageable(who), list = (await allAlerts()).filter((a) => (a.camp === "all" ? who.admin : mine.includes(a.camp)));
    for (const a of list) if (Date.parse(a.expires) + KEEP_MS < now().getTime()) await alerts.remove(a.id);
    const today = todayEastern(now());
    const phones = (await liveSubs()).filter((s) => who.admin || mine.some((c) => (s.follows[c] || "") >= today)).length;
    return reply(200, {
      me: { admin: !!who.admin, camps: mine },
      alerts: list.filter((a) => Date.parse(a.expires) + KEEP_MS >= now().getTime()).sort((a, b) => b.created.localeCompare(a.created)),
      pushReady: !!send,
      subscribers: phones,
    });
  };

  return {
    // Public: alerts that are showing now for a camp, plus those for every camp. camp "all" gives only the latter.
    async publicList(camp) {
      if (camp !== "all" && !Object.hasOwn(CAMPS, camp)) return fail(404, "Unknown camp.");
      const list = (await allAlerts()).filter(active).filter((a) => a.camp === "all" || a.camp === camp);
      return reply(200, { alerts: list.sort((a, b) => b.created.localeCompare(a.created)).map((a) => ({ id: a.id, camp: a.camp, level: a.level, message: a.message, created: a.created, expires: a.expires, ...(kindOf(a) ? { kind: kindOf(a) } : {}) })) });
    },

    list: (who) => view(who),

    async create(who, body) {
      const v = body && typeof body === "object" ? body : {};
      const camp = text(v.camp, 10) || "all";
      if (camp !== "all" && !Object.hasOwn(CAMPS, camp)) return fail(400, "Pick a camp.");
      if (camp === "all" ? !who.admin : !manages(who, camp)) return fail(403, camp === "all" ? "Only a council admin can send alerts to all camps." : "Your account is not set up to send alerts for this camp.");
      const message = text(v.message, 240);
      if (message.length < 3) return fail(400, "Write the alert (3 to 240 characters).");
      const level = LEVELS.includes(v.level) ? v.level : "info";
      const hours = Number(v.hours);
      if (!Number.isFinite(hours) || hours < 1 || hours > 168) return fail(400, "Pick how long it shows (1 to 168 hours).");
      const list = await allAlerts();
      if (list.filter(active).length >= MAX_ACTIVE) return fail(400, "Too many alerts are showing. Remove one first.");
      const created = now();
      const alert = { id: randomUUID(), camp, level, message, created: created.toISOString(), expires: new Date(created.getTime() + hours * 3600000).toISOString(), createdBy: who.user, push: null };
      // kind: what an automatic notice is about ("forecast" storms, "lightning"), so the site can fold the forecast one into
      // its own thunderstorm banner instead of showing the same storm twice. Staff notices have none.
      if (KINDS.includes(v.kind)) alert.kind = v.kind;
      if (v.push === true) alert.push = send ? await this.push(alert) : { sent: 0, failed: 0, skipped: "Push notifications are not set up yet." };
      await alerts.put(alert.id, alert);
      return view(who);
    },

    async remove(who, body) {
      const record = (await allAlerts()).find((a) => a.id === (body && body.id));
      if (!record || (record.camp === "all" ? !who.admin : !manages(who, record.camp))) return fail(404, "That alert was not found.");
      await alerts.remove(record.id);
      return view(who);
    },

    // Sends to every phone that follows the alert's camp. Phones that have gone away are dropped.
    async push(alert) {
      const payload = JSON.stringify({ title: (alert.level === "warning" ? "Warning: " : "") + (alert.camp === "all" ? "Council camps" : CAMPS[alert.camp].name), body: alert.message, url: alert.camp === "all" ? "/" : "/" + CAMPS[alert.camp].slug + "/", tag: alert.id, level: alert.level });
      const today = todayEastern(now());
      const targets = (await liveSubs()).filter((s) => (alert.camp === "all" ? Object.values(s.follows).some((d) => d >= today) : (s.follows[alert.camp] || "") >= today));
      // On-duty campmasters, unless the same device already follows the camp.
      const duty = onDuty ? (await onDuty.list(alert.camp)).filter((d) => !targets.some((t) => t.endpoint === d.endpoint)).map((d) => ({ ...d, staff: true })) : [];
      targets.push(...duty);
      let sent = 0, failed = 0;
      for (let i = 0; i < targets.length; i += 25) {
        await Promise.all(targets.slice(i, i + 25).map(async (s) => {
          try {
            await send({ endpoint: s.endpoint, keys: s.keys }, payload, { TTL: 3 * 3600, urgency: alert.level === "warning" ? "high" : "normal" });
            sent++;
          } catch (e) {
            failed++;
            if (e && (e.statusCode === 404 || e.statusCode === 410)) await (s.staff ? onDuty.gone(s.id) : subs.remove(s.id));
          }
        }));
      }
      return { sent, failed };
    },

    // Developer test: one notification to the caller's own phone, which must already be signed up. Nobody else gets it.
    async testPush(who, body) {
      if (!who || !(who.admin || who.roles.includes("developer"))) return fail(403, "Your account does not have access to this.");
      if (!send) return fail(503, "Push notifications are not set up yet.");
      const v = body && typeof body === "object" ? body : {};
      if (typeof v.endpoint !== "string") return fail(400, "That subscription is not valid.");
      const id = idOf(v.endpoint), found = (await liveSubs()).find((s) => s.id === id);
      if (!found) return fail(404, "This device isn't signed up for phone alerts. Turn them on from Phone alerts first.");
      const last = testSent.get(id) || 0;
      if (now().getTime() - last < 10000) return fail(429, "Wait a few seconds between tests.");
      testSent.set(id, now().getTime());
      const level = v.level === "warning" ? "warning" : "info";
      const message = text(v.message, 240) || "This is a test from the developer dashboard.";
      const payload = JSON.stringify({ title: (level === "warning" ? "Warning: " : "") + "Test alert", body: message, url: "/", level, tag: "devtest" });
      try {
        await send({ endpoint: found.endpoint, keys: found.keys }, payload, { TTL: 300, urgency: level === "warning" ? "high" : "normal" });
      } catch (e) {
        if (e && (e.statusCode === 404 || e.statusCode === 410)) { await subs.remove(found.id); return fail(410, "This device's sign-up has expired. Turn phone alerts on again."); }
        return fail(502, "The test could not be delivered. Try again.");
      }
      return reply(200, { sent: 1 });
    },

    // Public: a phone asks to follow camps until dates it chooses. Calling again with the same phone replaces its choices.
    async subscribe(body) {
      const v = body && typeof body === "object" ? body : {};
      const sub = v.subscription && typeof v.subscription === "object" ? v.subscription : {};
      const { endpoint } = sub, keys = sub.keys || {};
      if (typeof endpoint !== "string" || endpoint.length > 600 || !/^https:\/\//.test(endpoint)) return fail(400, "That subscription is not valid.");
      if (typeof keys.p256dh !== "string" || typeof keys.auth !== "string" || keys.p256dh.length > 200 || keys.auth.length > 100) return fail(400, "That subscription is not valid.");
      const today = todayEastern(now()), last = todayEastern(new Date(now().getTime() + MAX_FOLLOW_DAYS * 86400000));
      const follows = {};
      for (const [camp, until] of Object.entries(v.follows && typeof v.follows === "object" ? v.follows : {})) {
        if (!Object.hasOwn(CAMPS, camp)) return fail(400, "Pick a valid camp.");
        if (!isDate(until)) return fail(400, "Pick an end date for each camp.");
        if (until < today) return fail(400, "An end date is in the past.");
        if (until > last) return fail(400, "An end date is too far ahead (about a year at most).");
        follows[camp] = until;
      }
      if (!Object.keys(follows).length) return fail(400, "Pick at least one camp.");
      const id = idOf(endpoint);
      const existing = await liveSubs();
      if (!existing.some((s) => s.id === id) && existing.length >= MAX_SUBSCRIBERS) return fail(503, "Notifications are full right now.");
      await subs.put(id, { id, endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth }, follows, created: (existing.find((s) => s.id === id) || {}).created || now().toISOString() });
      return reply(200, { follows });
    },

    async unsubscribe(body) {
      if (!body || typeof body.endpoint !== "string") return fail(400, "That subscription is not valid.");
      await subs.remove(idOf(body.endpoint));
      return reply(200, { ok: true });
    },

    // Which camps a phone still follows, and until when, so the settings page can show them. null if the phone is not signed up.
    async mine(body) {
      if (!body || typeof body.endpoint !== "string") return fail(400, "That subscription is not valid.");
      const found = (await liveSubs()).find((s) => s.id === idOf(body.endpoint));
      if (!found) return reply(200, { follows: null });
      const today = todayEastern(now());
      return reply(200, { follows: Object.fromEntries(Object.entries(found.follows).filter(([, d]) => d >= today)) });
    },
  };
}

const staffRequest = (service, request) =>
  staffRoute({ get: (who) => service.list(who), post: (who, body) => service.create(who, body), delete: (who, body) => service.remove(who, body) }, request, "campadmin");

module.exports = { createAlerts, staffRequest, idOf };
