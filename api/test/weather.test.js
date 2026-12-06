"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { kindOf, summarize, createWeather } = require("../src/lib/weather");

const START = Date.parse("2026-07-10T10:00:00-04:00");
// Hourly periods in camp local time, like the National Weather Service sends them.
const periods = (n, change = () => ({})) => Array.from({ length: n }, (_, i) => {
  const local = (t) => new Date(t - 4 * 3600000).toISOString().slice(0, 19) + "-04:00";
  const startTime = local(START + i * 3600000), h = Number(startTime.slice(11, 13));
  return { startTime, endTime: local(START + (i + 1) * 3600000), temperature: 70 + (h % 12), isDaytime: h >= 6 && h < 18, shortForecast: "Sunny", probabilityOfPrecipitation: { value: 0 }, ...change(i) };
});
const storms = (from, to) => (i) => (i >= from && i <= to ? { shortForecast: "Chance Showers And Thunderstorms", probabilityOfPrecipitation: { value: 30 + i } } : {});

test("a slight chance is not drawn as rain", () => {
  assert.strictEqual(kindOf("Slight Chance Showers And Thunderstorms", 20), "cloudy");
  assert.strictEqual(kindOf("Showers And Thunderstorms Likely", 70), "storm");
  assert.strictEqual(kindOf("Mostly Sunny", 0), "partly");
  assert.strictEqual(kindOf("Mostly Cloudy", 0), "cloudy");
});

test("finds the first thunderstorms within 24 hours", () => {
  const w = summarize(periods(80, storms(4, 6)), START + 60000);
  assert.deepStrictEqual(w.storm, { start: "2026-07-10T14:00:00-04:00", end: "2026-07-10T17:00:00-04:00", chance: 36 });
  assert.strictEqual(summarize(periods(80, storms(30, 31)), START + 60000).storm, null);
});

test("every day with highs, lows and the stormy day marked", () => {
  const w = summarize(periods(80, storms(28, 29)), START + 60000);
  assert.deepStrictEqual(w.days.map((d) => d.date), ["2026-07-10", "2026-07-11", "2026-07-12", "2026-07-13"]);
  assert.deepStrictEqual(w.days.map((d) => d.kind), ["clear", "storm", "clear", "clear"]);
  assert.strictEqual(w.days[1].high, 81);
  assert.strictEqual(w.days[1].low, 70);
});

test("old or failed forecasts are unknown, never calm", async () => {
  assert.strictEqual(summarize(periods(3), START + 10 * 3600000).state, "unknown");
  assert.strictEqual(summarize(undefined, START).state, "unknown");
  const failing = createWeather(async () => ({ ok: false, status: 500 }), () => START, "cs");
  assert.deepStrictEqual(await failing(), { state: "unknown" });
});

test("looks up the camp's location, then caches the forecast", async () => {
  const seen = [];
  const fetcher = async (url, options) => {
    seen.push(url);
    assert.ok(options.headers["User-Agent"]);
    const body = url.includes("/points/") ? { properties: { forecastHourly: "https://api.weather.gov/gridpoints/X/1,2/forecast/hourly" } } : { properties: { periods: periods(30) } };
    return { ok: true, json: async () => body };
  };
  const weather = createWeather(fetcher, () => START + 60000, "shsr");
  assert.strictEqual((await weather()).state, "ok");
  await weather();
  assert.deepStrictEqual(seen, ["https://api.weather.gov/points/28.5164,-82.5405", "https://api.weather.gov/gridpoints/X/1,2/forecast/hourly"]);
});

test("each day has an evening summary from 6 PM for Friday night", () => {
  const periods = [];
  for (let h = 0; h < 24; h++) periods.push({ startTime: `2026-07-10T${String(h).padStart(2, "0")}:00:00-04:00`, endTime: `2026-07-10T${String((h + 1) % 24).padStart(2, "0")}:00:00-04:00`, temperature: h >= 18 ? 70 - (h - 18) : 85, shortForecast: h === 20 ? "Chance Showers And Thunderstorms" : "Sunny", probabilityOfPrecipitation: { value: h === 20 ? 60 : 5 }, isDaytime: h >= 7 && h < 20 });
  const w = summarize(periods, Date.parse("2026-07-10T00:30:00-04:00"));
  assert.strictEqual(w.days[0].evening.kind, "storm");
  assert.strictEqual(w.days[0].evening.chance, 60);
  assert.strictEqual(w.days[0].evening.low, 66);
});
