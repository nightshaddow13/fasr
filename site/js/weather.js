"use strict";
// Header weather, thunderstorm banner and 3-day forecast. A missing banner never means "safe".
(function () {
  const hero = document.querySelector("header.hero");
  const unavailable = () => el("p", "", "The forecast is not available right now.");
  const time = (iso) => new Date(iso).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).replace(":00", "");
  const when = (iso) => time(iso) + (iso.slice(0, 10) === today() ? " today" : iso.slice(0, 10) === addDays(today(), 1) ? " tomorrow" : "");
  let layer = null, layerKey = "";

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
    $("wxDays").replaceChildren(...data.days.map((d) => {
      const card = el("div", "torn wx-day");
      const name = d.date === today() ? (d.night ? "Tonight" : "Rest of today") : fmt(d.date, { weekday: "long", month: "short", day: "numeric" });
      card.append(el("h3", "", name), wx.icon(d.kind, d.night), el("p", "", d.text),
        el("p", "wx-temps", "High " + d.high + "° · Low " + d.low + "°"),
        el("p", "small", d.chance + "% chance of precipitation"));
      return card;
    }));
  }

  // The camp's opening animation plays first; weather appears when it is done.
  Promise.all([window.campWeather, window.introDone]).then(([data]) => draw(data));
  setInterval(() => getWeather().then(draw), 10 * 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) getWeather().then(draw); });
})();
