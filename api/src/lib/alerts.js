"use strict";
// Staff alerts for a camp (or every camp), shown on the site and optionally pushed to phones.
//   alert:        { id, camp ("all" or a camp id), level ("info" | "warning"), message, created, expires, createdBy, push }
//   subscription: { id, endpoint, keys: { p256dh, auth }, camps: [camp ids], created }  (one per phone browser)
// Only campadmin sends alerts. Push needs VAPID keys (see docs/SETUP.md); without them alerts still show on the site.
const { randomUUID, createHash } = require("node:crypto");
const CAMPS = require("./camps");
const { reply, fail, text, staffRoute } = require("./roles");

const MAX_ACTIVE = 20;
const MAX_SUBSCRIBERS = 5000;
const LEVELS = ["info", "warning"];
const KEEP_MS = 7 * 24 * 3600000; // expired alerts are kept a week for the admin's history
const idOf = (endpoint) => createHash("sha256").update(endpoint).digest("hex").slice(0, 40);

function createAlerts({ alerts, subs, send, now = () => new Date() }) {
  const allAlerts = async () => (await alerts.list()).map((r) => r.data);
  const active = (a) => Date.parse(a.expires) > now().getTime();
  const view = async () => {
    const list = await allAlerts();
    for (const a of list) if (Date.parse(a.expires) + KEEP_MS < now().getTime()) await alerts.remove(a.id);
    return reply(200, { alerts: list.filter((a) => Date.parse(a.expires) + KEEP_MS >= now().getTime()).sort((a, b) => b.created.localeCompare(a.created)), pushReady: !!send, subscribers: (await subs.list()).length });
  };

  return {
    // Public: alerts that are showing now for a camp, plus those for every camp. camp "all" gives only the latter.
    async publicList(camp) {
      if (camp !== "all" && !Object.hasOwn(CAMPS, camp)) return fail(404, "Unknown camp.");
      const list = (await allAlerts()).filter(active).filter((a) => a.camp === "all" || a.camp === camp);
      return reply(200, { alerts: list.sort((a, b) => b.created.localeCompare(a.created)).map(({ id, camp: c, level, message, created, expires }) => ({ id, camp: c, level, message, created, expires })) });
    },

    list: view,

    async create(who, body) {
      if (!who.admin) return fail(403, "Only an admin can send alerts.");
      const v = body && typeof body === "object" ? body : {};
      const camp = text(v.camp, 10) || "all";
      if (camp !== "all" && !Object.hasOwn(CAMPS, camp)) return fail(400, "Pick a camp.");
      const message = text(v.message, 240);
      if (message.length < 3) return fail(400, "Write the alert (3 to 240 characters).");
      const level = LEVELS.includes(v.level) ? v.level : "info";
      const hours = Number(v.hours);
      if (!Number.isFinite(hours) || hours < 1 || hours > 168) return fail(400, "Pick how long it shows (1 to 168 hours).");
      const list = await allAlerts();
      if (list.filter(active).length >= MAX_ACTIVE) return fail(400, "Too many alerts are showing. Remove one first.");
      const created = now();
      const alert = { id: randomUUID(), camp, level, message, created: created.toISOString(), expires: new Date(created.getTime() + hours * 3600000).toISOString(), createdBy: who.user, push: null };
      if (v.push === true) alert.push = send ? await this.push(alert) : { sent: 0, failed: 0, skipped: "Push notifications are not set up yet." };
      await alerts.put(alert.id, alert);
      return view();
    },

    async remove(who, body) {
      if (!who.admin) return fail(403, "Only an admin can remove alerts.");
      const record = (await allAlerts()).find((a) => a.id === (body && body.id));
      if (!record) return fail(404, "That alert was not found.");
      await alerts.remove(record.id);
      return view();
    },

    // Sends to every phone that follows the alert's camp. Phones that have gone away are dropped.
    async push(alert) {
      const payload = JSON.stringify({ title: (alert.level === "warning" ? "Warning: " : "") + (alert.camp === "all" ? "Council camps" : CAMPS[alert.camp].name), body: alert.message, url: alert.camp === "all" ? "/" : "/" + CAMPS[alert.camp].slug + "/", tag: alert.id });
      const targets = (await subs.list()).map((r) => r.data).filter((s) => alert.camp === "all" || s.camps.includes(alert.camp));
      let sent = 0, failed = 0;
      for (let i = 0; i < targets.length; i += 25) {
        await Promise.all(targets.slice(i, i + 25).map(async (s) => {
          try {
            await send({ endpoint: s.endpoint, keys: s.keys }, payload, { TTL: 3 * 3600, urgency: alert.level === "warning" ? "high" : "normal" });
            sent++;
          } catch (e) {
            failed++;
            if (e && (e.statusCode === 404 || e.statusCode === 410)) await subs.remove(s.id);
          }
        }));
      }
      return { sent, failed };
    },

    // Public: a phone asks to follow some camps. Calling again with the same phone changes its camps.
    async subscribe(body) {
      const v = body && typeof body === "object" ? body : {};
      const sub = v.subscription && typeof v.subscription === "object" ? v.subscription : {};
      const { endpoint } = sub, keys = sub.keys || {};
      if (typeof endpoint !== "string" || endpoint.length > 600 || !/^https:\/\//.test(endpoint)) return fail(400, "That subscription is not valid.");
      if (typeof keys.p256dh !== "string" || typeof keys.auth !== "string" || keys.p256dh.length > 200 || keys.auth.length > 100) return fail(400, "That subscription is not valid.");
      const camps = [...new Set(Array.isArray(v.camps) ? v.camps : [])].filter((c) => Object.hasOwn(CAMPS, c));
      if (!camps.length) return fail(400, "Pick at least one camp.");
      const id = idOf(endpoint);
      const existing = (await subs.list()).map((r) => r.data);
      if (!existing.some((s) => s.id === id) && existing.length >= MAX_SUBSCRIBERS) return fail(503, "Notifications are full right now.");
      await subs.put(id, { id, endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth }, camps, created: (existing.find((s) => s.id === id) || {}).created || now().toISOString() });
      return reply(200, { camps });
    },

    async unsubscribe(body) {
      if (!body || typeof body.endpoint !== "string") return fail(400, "That subscription is not valid.");
      await subs.remove(idOf(body.endpoint));
      return reply(200, { ok: true });
    },

    // Which camps a phone follows, so the settings page can show them.
    async mine(body) {
      if (!body || typeof body.endpoint !== "string") return fail(400, "That subscription is not valid.");
      const found = (await subs.list()).map((r) => r.data).find((s) => s.id === idOf(body.endpoint));
      return reply(200, { camps: found ? found.camps : null });
    },
  };
}

const staffRequest = (service, request) =>
  staffRoute({ get: () => service.list(), post: (who, body) => service.create(who, body), delete: (who, body) => service.remove(who, body) }, request, []);

module.exports = { createAlerts, staffRequest, idOf };
