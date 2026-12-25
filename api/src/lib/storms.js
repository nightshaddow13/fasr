"use strict";
// Automatic storm notices. Run every few minutes by .github/workflows/storm-check.yml through POST /api/internal/storms.
// For each camp it posts a warning (shown on the site and pushed to phones following that camp) when
//   - the camp's lightning alert turns on (the same feed as the council's timer widget), or
//   - the forecast puts thunderstorms within the next few hours.
// It says each thing once: state is kept per camp so a storm is not announced again every run. It never says anything is safe.
const CAMPS = require("./camps");

const SOON_MS = 3 * 3600000; // forecast storms starting within this long
const SYSTEM = { user: "storm monitor", admin: true, roles: [] };
const clock = (iso) => new Date(iso).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).replace(":00", "");

function createStorms({ alerts, state, lightning, weather, now = () => new Date() }) {
  return async function check() {
    const saved = Object.fromEntries((await state.list()).map((r) => [r.rowKey, r.data]));
    const report = {};
    for (const camp of Object.keys(CAMPS)) {
      const prev = saved[camp] || {}, next = { ...prev }, said = [];
      const lx = await Promise.resolve(lightning[camp]()).catch(() => ({ state: "unknown" }));
      if (lx.state === "active" && !prev.lightning) {
        await alerts.create(SYSTEM, { camp, level: "warning", message: "Lightning alert at camp: seek shelter. Wait for the official all clear.", hours: 3, push: true, kind: "lightning" });
        next.lightning = true;
        said.push("lightning");
      } else if (lx.state === "inactive") next.lightning = false; // an unknown reading leaves it as it was
      const wx = await Promise.resolve(weather[camp]()).catch(() => ({ state: "unknown" }));
      const storm = wx.state === "ok" && wx.storm;
      if (storm && Date.parse(storm.start) <= now().getTime() + SOON_MS && Date.parse(storm.end) > now().getTime() && prev.stormStart !== storm.start) {
        const when = Date.parse(storm.start) <= now().getTime() ? "now" : "around " + clock(storm.start);
        await alerts.create(SYSTEM, { camp, level: "warning", message: "Thunderstorms in the forecast " + when + ". Watch the sky and follow camp staff.", hours: 4, push: true, kind: "forecast" });
        next.stormStart = storm.start;
        said.push("forecast");
      }
      if (JSON.stringify(next) !== JSON.stringify(prev)) await state.put(camp, next);
      report[camp] = said;
    }
    return report;
  };
}

module.exports = { createStorms };
