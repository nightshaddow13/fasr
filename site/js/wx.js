"use strict";
// Weather artwork for the camp pages. Loaded early so the forecast is requested right away.
const wx = (function () {
  const NS = "http://www.w3.org/2000/svg";
  const camp = document.body.dataset.camp;
  const node = (name, attrs) => {
    const e = document.createElementNS(NS, name);
    for (const key in attrs) e.setAttribute(key, attrs[key]);
    return e;
  };
  const CLOUD = "M14 38 a9 9 0 0 1 1-18 a13 13 0 0 1 25-3 a10.5 10.5 0 0 1 -1 21 Z";

  // A small picture of the weather: sun or moon, cloud, rain, lightning, fog or wind.
  function icon(kind, night) {
    const svg = node("svg", { class: "wx-icon", viewBox: "0 0 56 56", "aria-hidden": "true" });
    const path = (d, attrs) => svg.append(node("path", Object.assign({ d }, attrs)));
    const line = (d, color) => path(d, { stroke: color, "stroke-width": 3, "stroke-linecap": "round", fill: "none" });
    if (kind === "clear" || kind === "partly" || kind === "windy") {
      if (night) path("M34 8 a18 18 0 1 0 14 26 a15 15 0 0 1 -14 -26 Z", { fill: "#fff1b8" });
      else {
        svg.append(node("circle", { cx: 28, cy: 24, r: 11, fill: "#ffd23f" }));
        line("M28 4V9 M28 39V44 M8 24H13 M43 24H48 M14 10l4 4 M38 34l4 4 M42 10l-4 4 M18 34l-4 4", "#ffd23f");
      }
    }
    if (kind === "partly") path(CLOUD, { fill: "#fff", transform: "translate(8 14) scale(.8)" });
    if (kind === "cloudy" || kind === "rain" || kind === "storm") path(CLOUD, { fill: kind === "cloudy" ? "#fff" : "#cdd8e0", transform: "translate(2 0)" });
    if (kind === "rain") line("M19 42l-3 8 M29 42l-3 8 M39 42l-3 8", "#7fd0ff");
    if (kind === "storm") path("M30 36 L20 48 H27 L23 56 L38 43 H30 L35 36 Z", { fill: "#ffd23f" });
    if (kind === "fog") line("M8 18H44 M14 28H50 M6 38H40 M16 48H46", "#fff");
    if (kind === "windy") line("M8 42H36q7 0 5-6 M14 50H44", "#fff");
    return svg;
  }

  // Every so often a shooting star streaks across the night sky, at a random spot, angle and speed.
  function shootingStars(layer) {
    (function next() {
      setTimeout(() => {
        if (!layer.isConnected && layer.dataset.seen) return; // the scene was replaced: stop
        layer.dataset.seen = "1";
        if (!document.hidden && layer.animate) {
          const star = document.createElement("span");
          star.className = "wx-shoot";
          star.style.left = 5 + Math.random() * 55 + "%";
          star.style.top = 3 + Math.random() * 35 + "%";
          layer.append(star);
          const angle = 15 + Math.random() * 25, run = 220 + Math.random() * 260;
          star.animate(
            [{ transform: "rotate(" + angle + "deg) translateX(0)", opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.6 }, { transform: "rotate(" + angle + "deg) translateX(" + run + "px)", opacity: 0 }],
            { duration: 650 + Math.random() * 500, easing: "ease-in" }
          ).finished.then(() => star.remove(), () => star.remove());
        }
        next();
      }, 5000 + Math.random() * 12000);
    })();
  }

  // Moving weather that fills its parent. Empty for people who ask for reduced motion.
  function scene(current) {
    const layer = document.createElement("div");
    const kind = current.kind;
    layer.className = "wx-scene wx-" + kind + (current.night ? " wx-night" : "");
    layer.setAttribute("aria-hidden", "true");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return layer;
    const add = (cls, count, place) => {
      for (let i = 0; i < count; i++) {
        const e = document.createElement("span");
        e.className = cls;
        place(e.style, i);
        layer.append(e);
      }
    };
    const spread = (i, count) => ((i * 61.8) % 100) * (count ? 1 : 0) + "%";
    const clouds = (count) => add("wx-cloud", count, (s, i) => { s.top = (i * 17) % 55 + "%"; s.animationDelay = -i * 7 + "s"; s.animationDuration = 26 + (i % 3) * 8 + "s"; });
    if (kind === "clear" || kind === "partly") {
      if (current.night) {
        // Scattered, not in rows: a hash of the star's number gives each one its own spot, size and twinkle (stable between redraws).
        const rnd = (i, salt) => { const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return x - Math.floor(x); };
        add("wx-star", 60, (s, i) => {
          const size = 1.5 + Math.pow(rnd(i, 3), 2.2) * 3.2; // mostly small, a few bright ones
          s.left = rnd(i, 1) * 100 + "%";
          s.top = Math.pow(rnd(i, 2), 1.3) * 78 + "%";
          s.width = s.height = size + "px";
          s.opacity = 0.55 + rnd(i, 4) * 0.45;
          s.animationDuration = 1.2 + rnd(i, 5) * 2.4 + "s";
          s.animationDelay = -rnd(i, 6) * 4 + "s";
        });
        shootingStars(layer);
      }
      else add("wx-sun", 1, () => {});
    }
    if (kind === "partly") clouds(3);
    if (kind === "cloudy" || kind === "rain" || kind === "storm") clouds(5);
    if (kind === "rain" || kind === "storm") add("wx-drop", 45, (s, i) => { s.left = spread(i, 45); s.animationDelay = -(i % 11) * 0.13 + "s"; s.animationDuration = 0.8 + (i % 4) * 0.12 + "s"; });
    if (kind === "storm") add("wx-flash", 1, () => {});
    if (kind === "fog") add("wx-mist", 3, (s, i) => { s.top = 25 + i * 25 + "%"; s.animationDelay = -i * 4 + "s"; });
    if (kind === "windy") add("wx-gust", 8, (s, i) => { s.top = (i * 29) % 80 + "%"; s.animationDelay = -i * 0.5 + "s"; });
    return layer;
  }

  // Icon with the temperature and a few words.
  function badge(current) {
    const e = document.createElement("div");
    e.className = "wx-badge";
    const words = document.createElement("span");
    words.textContent = current.temp + "°F, " + current.text;
    e.append(icon(current.kind, current.night), words);
    return e;
  }

  // Smoke: grey wisps that rise, spread and fade, for a fire put out by rain. Static (a faint haze) for reduced motion.
  function smoke() {
    const box = document.createElement("div");
    box.className = "wx-smoke";
    box.setAttribute("aria-hidden", "true");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (let i = 0; i < (calm ? 6 : 16); i++) {
      const puff = document.createElement("span");
      puff.className = "wx-puff";
      const size = 70 + ((i * 37) % 60);
      puff.style.cssText = "left:" + ((i * 61.8) % 100) + "%;width:" + size + "px;height:" + size + "px;--drift:" + (((i * 29) % 70) - 20) + "px";
      if (!calm) { puff.style.animationDuration = 6 + (i % 5) * 1.3 + "s"; puff.style.animationDelay = -(i * 0.9) + "s"; }
      else puff.style.opacity = ".35";
      box.append(puff);
    }
    return box;
  }

  return { camp, icon, scene, badge, smoke };
})();

// Preview any weather: ?weather=clear|partly|cloudy|rain|storm|fog|windy, with &time=night for after dark.
const previewWx = new URLSearchParams(location.search);
const WX_TEXT = { clear: "Sunny", partly: "Partly Cloudy", cloudy: "Cloudy", rain: "Rain Showers", storm: "Thunderstorms", fog: "Fog", windy: "Windy" };
const getWeather = () => fetch("/api/weather?camp=" + wx.camp)
  .then((r) => (r.ok ? r.json() : { state: "unknown" }))
  .catch(() => ({ state: "unknown" }))
  .then((d) => {
    const kind = previewWx.get("weather");
    if (!WX_TEXT[kind]) return d;
    const night = previewWx.get("time") === "night";
    return { ...d, state: "ok", days: d.days || [], current: { temp: 72, text: WX_TEXT[kind] + (night ? " (preview)" : ""), kind, night } };
  });
window.campWeather = getWeather();
