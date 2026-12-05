"use strict";
// Reads the same public feed as the council's camp lightning timer widgets (Earth Networks).
// It is not a documented API and may change. The answer is "active", "inactive" or "unknown", never "safe".
// Only the alert state and countdown are passed on; the feed's other fields are dropped.
const CAMPS = require("./camps");
const feedUrl = (widget) => `https://cdn-oas.api.earthnetworks.com/OASWidget.ashx?widgetId=${widget}&firstCall=1&callback=cb&todo=jsonp`;

// The feed looks like: cb('[{ ..., "widgetData": { "hasConnection": "Up", "lxAlert": {...} } }]')
function parse(text) {
  const match = /^\s*cb\(\s*([\s\S]*?)\s*\)\s*;?\s*$/.exec(text);
  if (!match) throw new Error("Unexpected feed format");
  let body = match[1];
  if (body[0] === "'") body = body.slice(1, -1).replace(/\\'/g, "'");
  let data = JSON.parse(body);
  if (typeof data === "string") data = JSON.parse(data);
  let widget = (Array.isArray(data) ? data[0] : data).widgetData;
  if (typeof widget === "string") widget = JSON.parse(widget);
  return widget;
}

function status(widget) {
  const alert = widget && widget.lxAlert;
  if (!alert || typeof alert.hasAlerts !== "boolean") return { state: "unknown" };
  if (!alert.hasAlerts && alert.underManualAlert !== true) {
    // Flaming Arrow reports "Up"; the other camps' widgets report "Not Set".
    return { state: ["Up", "Not Set"].includes(widget.hasConnection) ? "inactive" : "unknown" };
  }
  const c = widget.closestFlash || alert;
  const seconds = (Number(c.countdownhours) || 0) * 3600 + (Number(c.countdownmins) || 0) * 60 + (Number(c.countdownsecs) || 0);
  return { state: "active", secondsLeft: seconds > 0 && seconds < 13 * 3600 ? seconds : null };
}

function createLightning(fetcher = fetch, now = Date.now, camp = "fasr") {
  let cached = null;
  return async function () {
    if (cached && now() - cached.at < 20000) return withAge(cached, now());
    let value;
    try {
      const r = await fetcher(feedUrl(CAMPS[camp].widget), { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      value = status(parse(await r.text()));
    } catch (e) {
      value = { state: "unknown" }; // never reuse an old "inactive" after a failure
    }
    cached = { at: now(), value };
    return withAge(cached, now());
  };
}
// Take the time spent in the cache off the countdown.
function withAge({ at, value }, time) {
  if (!value.secondsLeft) return value;
  return { ...value, secondsLeft: Math.max(0, value.secondsLeft - Math.round((time - at) / 1000)) };
}

module.exports = { parse, status, createLightning, feedUrl };
