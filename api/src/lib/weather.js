"use strict";
// National Weather Service hourly forecast for each camp (https://www.weather.gov/documentation/services-web-api).
// The answer is "ok" or "unknown". No storm in the answer does not mean the weather is safe.
const CAMPS = require("./camps");
const HEADERS = { "User-Agent": "fasr-camps (https://github.com/nightshaddow13/fasr)", Accept: "application/geo+json" };
const THUNDER = /thunder|t-?storm/i;
const WET = /rain|shower|drizzle/i;

// Which artwork fits one forecast hour. A slight chance of rain is not drawn as rain.
function kindOf(text, chance) {
  const likely = chance >= 50 || !/chance/i.test(text);
  if (THUNDER.test(text)) return likely ? "storm" : "cloudy";
  if (WET.test(text)) return likely ? "rain" : "cloudy";
  if (/fog|haze|smoke/i.test(text)) return "fog";
  if (/partly|mostly sunny/i.test(text)) return "partly";
  if (/cloudy|overcast/i.test(text)) return "cloudy";
  if (/wind|breezy|blustery/i.test(text)) return "windy";
  return "clear";
}

const hour = (p) => {
  const text = String(p.shortForecast || "").slice(0, 80);
  const chance = Number(p.probabilityOfPrecipitation && p.probabilityOfPrecipitation.value) || 0;
  return { start: p.startTime, end: p.endTime, temp: Number(p.temperature), text, chance, night: p.isDaytime === false, kind: kindOf(text, chance), thunder: THUNDER.test(text) };
};

// The first run of forecast hours with thunderstorms that starts within 24 hours.
function nextStorm(hours, now) {
  const first = hours.findIndex((h) => h.thunder && Date.parse(h.start) < now + 24 * 3600000);
  if (first < 0) return null;
  let last = first;
  while (hours[last + 1] && hours[last + 1].thunder) last++;
  return { start: hours[first].start, end: hours[last].end, chance: Math.max(...hours.slice(first, last + 1).map((h) => h.chance)) };
}

// Each forecast day (about a week; today is the hours still to come). Dates and hours are camp local time.
function forecastDays(hours) {
  const byDate = new Map();
  for (const h of hours) {
    const date = h.start.slice(0, 10);
    if (!byDate.has(date)) byDate.set(date, []);
    byDate.get(date).push(h);
  }
  return [...byDate].map(([date, all]) => {
    const daytime = all.filter((h) => !h.night);
    const main = daytime.length ? daytime : all;
    const noon = main.find((h) => Number(h.start.slice(11, 13)) >= 13) || main[0];
    const pick = main.find((h) => h.thunder) || main.find((h) => WET.test(h.text)) || noon;
    const kind = pick.thunder ? "storm" : WET.test(pick.text) ? "rain" : pick.kind;
    const temps = all.map((h) => h.temp);
    // From 6 PM on, for "Friday night" in the weekend forecast.
    const late = all.filter((h) => Number(h.start.slice(11, 13)) >= 18);
    const lp = late.find((h) => h.thunder) || late.find((h) => WET.test(h.text)) || late[Math.min(2, late.length - 1)];
    const evening = lp ? { low: Math.min(...late.map((h) => h.temp)), chance: Math.max(...late.map((h) => h.chance)), text: lp.text, kind: lp.thunder ? "storm" : WET.test(lp.text) ? "rain" : lp.kind } : null;
    return { date, high: Math.max(...temps), low: Math.min(...temps), chance: Math.max(...all.map((h) => h.chance)), text: pick.text, kind, night: !daytime.length, evening };
  });
}

function summarize(periods, now) {
  const hours = (periods || []).filter((p) => Date.parse(p.endTime) > now && Number.isFinite(p.temperature)).map(hour);
  // A forecast that does not cover the current hour is out of date.
  if (!hours.length || Date.parse(hours[0].start) > now + 3600000) return { state: "unknown" };
  const { temp, text, kind, night } = hours[0];
  return { state: "ok", current: { temp, text, kind, night }, storm: nextStorm(hours, now), days: forecastDays(hours) };
}

function createWeather(fetcher = fetch, now = Date.now, camp = "fasr") {
  let url = null, urlAt = 0, cached = null;
  const get = async (address) => {
    const r = await fetcher(address, { headers: HEADERS, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  };
  return async function () {
    // Forecasts are kept for 15 minutes, failures for one.
    if (!cached || now() - cached.at > (cached.periods ? 15 : 1) * 60000) {
      try {
        if (!url || now() - urlAt > 12 * 3600000) {
          const [lat, lon] = CAMPS[camp].at;
          const next = (await get(`https://api.weather.gov/points/${lat},${lon}`)).properties.forecastHourly;
          if (!String(next).startsWith("https://api.weather.gov/")) throw new Error("Unexpected forecast address");
          url = next;
          urlAt = now();
        }
        cached = { at: now(), periods: (await get(url)).properties.periods };
      } catch (e) {
        url = null;
        cached = { at: now(), periods: null };
      }
    }
    return summarize(cached.periods, now());
  };
}

module.exports = { kindOf, summarize, createWeather };
