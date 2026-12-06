"use strict";
// Header weather, thunderstorm banner and forecast section (the weekend, or 3 days from the next camp event on a weekday). A missing banner never means "safe".
(function () {
  const hero = document.querySelector("header.hero");
  const unavailable = () => el("p", "", "The forecast is not available right now.");
  const time = (iso) => new Date(iso).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).replace(":00", "");
  const when = (iso) => time(iso) + (iso.slice(0, 10) === today() ? " today" : iso.slice(0, 10) === addDays(today(), 1) ? " tomorrow" : "");
  let layer = null, layerKey = "", events = [];
  const MEETING = /roundtable|committee|meeting|training/i; // district business is not a camp event to plan weather for
  const isWeekend = (date) => [0, 6].includes(new Date(date + "T12:00:00").getDay());

  // The days to show: a camp event that touches a weekday wins (its first 3 days); otherwise the weekend.
  function pick(days) {
    const dates = days.map((d) => d.date), first = dates[0], last = dates[dates.length - 1];
    const weekdayEvent = events
      .filter((e) => !MEETING.test(e.title) && e.end >= first && e.start <= last)
      .sort((a, b) => a.start.localeCompare(b.start))
      .find((e) => dates.some((d) => d >= e.start && d <= e.end && !isWeekend(d)));
    if (weekdayEvent) {
      const from = dates.find((d) => d >= weekdayEvent.start) || first;
      return { title: "Forecast for " + weekdayEvent.title, days: days.filter((d) => d.date >= from).slice(0, 3) };
    }
    // Friday night, Saturday and Sunday; on a Sunday, the coming weekend.
    const sunday = new Date().getDay() === 0;
    const sat = days.find((d) => new Date(d.date + "T12:00:00").getDay() === 6);
    const sun = days.find((d) => new Date(d.date + "T12:00:00").getDay() === 0 && !(d.date === today() && sunday && sat));
    const fri = sat && days.find((d) => d.date === addDays(sat.date, -1) && d.evening);
    const weekend = [fri && { ...fri, friday: true }, sat, sun && (!sat || sun.date === addDays(sat.date, 1)) && sun].filter(Boolean);
    return { title: "Weekend forecast", days: weekend.length ? weekend : days.filter((d) => isWeekend(d.date)).slice(0, 2) };
  }

  function draw(data) {
    const ok = data.state === "ok";
    const storm = ok && data.storm && Date.parse(data.storm.end) > Date.now() ? data.storm : null;
    $("storm").hidden = !storm;
    if (storm) {
      const start = Date.parse(storm.start) <= Date.now() ? "In the forecast now" : "Around " + when(storm.start);
      const text = start + ", until about " + when(storm.end) + (storm.chance ? " · " + storm.chance + "% chance of precipitation" : "");
      if ($("stormWhen").textContent !== text) $("stormWhen").textContent = text; // do not make screen readers repeat it
    }

    $("wxNow").hidden = !ok;
    const key = ok ? data.current.kind + data.current.night : "";
    if (key !== layerKey) {
      if (layer) layer.remove();
      layer = ok ? wx.scene(data.current) : null;
      if (layer) hero.prepend(layer);
      layerKey = key;
    }
    if (ok) $("wxNow").replaceChildren(wx.badge(data.current));

    if (!ok) return $("wxDays").replaceChildren(unavailable());
    const shown = pick(data.days);
    $("fcTitle").textContent = shown.title;
    $("wxDays").replaceChildren(...shown.days.map((d) => {
      const card = el("div", "torn wx-day");
      if (d.friday) {
        card.append(el("h3", "", "Friday night"), wx.icon(d.evening.kind, true), el("p", "", d.evening.text),
          el("p", "wx-temps", "Low " + d.evening.low + "°"), el("p", "small", d.evening.chance + "% chance of precipitation"));
        return card;
      }
      const name = d.date === today() ? (d.night ? "Tonight" : "Rest of today") : fmt(d.date, { weekday: "long", month: "short", day: "numeric" });
      card.append(el("h3", "", name), wx.icon(d.kind, d.night), el("p", "", d.text),
        el("p", "wx-temps", "High " + d.high + "° · Low " + d.low + "°"),
        el("p", "small", d.chance + "% chance of precipitation"));
      return card;
    }));
  }

  // The camp's opening animation plays first; weather appears when it is done.
  window.campEvents.catch(() => []).then((list) => { events = list; });
  Promise.all([window.campWeather, window.introDone, window.campEvents.catch(() => [])]).then(([data]) => draw(data));
  setInterval(() => getWeather().then(draw), 10 * 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) getWeather().then(draw); });
})();
