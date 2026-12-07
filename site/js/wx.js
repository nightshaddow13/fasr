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
    // Every moving thing gets its own pseudo-random position, size, speed and phase (a hash of its number, so a redraw looks the same),
    // so nothing moves in step or lines up in rows. A salt picks a different number for each trait.
    const rnd = (i, salt) => { const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return x - Math.floor(x); };
    const clouds = (count) => add("wx-cloud", count, (s, i) => {
      s.top = rnd(i, 11) * 55 + "%";
      s.scale = (0.7 + rnd(i, 12) * 0.7).toFixed(2); // some big, some small
      s.animationDuration = 22 + rnd(i, 13) * 28 + "s";
      s.animationDelay = -rnd(i, 14) * 50 + "s";
    });
    if (kind === "clear" || kind === "partly") {
      if (current.night) {
        // Scattered, not in rows: a hash of the star's number gives each one its own spot, size and twinkle (stable between redraws).
        add("wx-star", 60, (s, i) => {
          const size = 1.5 + Math.pow(rnd(i, 3), 2.2) * 3.2; // mostly small, a few bright ones
          s.left = rnd(i, 1) * 100 + "%";
          s.top = Math.pow(rnd(i, 2), 1.3) * 78 + "%";
          s.width = s.height = size + "px";
          s.opacity = 0.55 + rnd(i, 4) * 0.45;
          s.animationDuration = 3 + rnd(i, 5) * 3 + "s";
          if (rnd(i, 7) < 0.2) s.setProperty("--tw", "wx-twinkle"); // about one star in five twinkles
          s.animationDelay = -rnd(i, 6) * 6 + "s";
        });
        shootingStars(layer);
      }
      else add("wx-sun", 1, () => {});
    }
    if (kind === "partly") clouds(3);
    if (kind === "cloudy" || kind === "rain" || kind === "storm") clouds(5);
    if (kind === "rain" || kind === "storm") add("wx-drop", 60, (s, i) => {
      s.left = rnd(i, 21) * 110 - 5 + "%";
      s.height = 10 + rnd(i, 22) * 16 + "px";
      s.opacity = 0.35 + rnd(i, 23) * 0.5;
      s.animationDuration = 0.55 + rnd(i, 24) * 0.7 + "s"; // quicker drops are the closer ones
      s.animationDelay = -rnd(i, 25) * 2 + "s";
    });
    if (kind === "storm") add("wx-flash", 1, (s) => { s.animationDuration = 6 + Math.random() * 6 + "s"; s.animationDelay = -Math.random() * 6 + "s"; });
    if (kind === "fog") add("wx-mist", 3, (s, i) => {
      s.top = 15 + i * 25 + rnd(i, 31) * 12 + "%";
      s.height = 34 + rnd(i, 32) * 30 + "px";
      s.animationDuration = 7 + rnd(i, 33) * 8 + "s";
      s.animationDelay = -rnd(i, 34) * 10 + "s";
      s.animationDirection = i % 2 ? "alternate-reverse" : "alternate";
    });
    if (kind === "windy") add("wx-gust", 10, (s, i) => {
      s.top = rnd(i, 41) * 85 + "%";
      s.width = 50 + rnd(i, 42) * 130 + "px";
      s.animationDuration = 1.8 + rnd(i, 43) * 3.4 + "s";
      s.animationDelay = -rnd(i, 44) * 5 + "s";
      s.opacity = 0.3 + rnd(i, 45) * 0.5;
    });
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
      const h = (salt) => { const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return x - Math.floor(x); };
      const size = 60 + h(1) * 80;
      puff.style.cssText = "left:" + h(2) * 100 + "%;width:" + size + "px;height:" + size + "px;--drift:" + (h(3) * 90 - 30).toFixed(0) + "px";
      if (!calm) { puff.style.animationDuration = 5 + h(4) * 5 + "s"; puff.style.animationDelay = -h(5) * 10 + "s"; }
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
    // &storm=on previews the thunderstorm forecast banner (marked "preview") over whatever weather is showing.
    if (previewWx.get("storm") === "on") {
      const t = Date.now();
      d = { ...d, storm: { start: new Date(t - 600000).toISOString(), end: new Date(t + 3 * 3600000).toISOString(), chance: 80, preview: true } };
    }
    const kind = previewWx.get("weather");
    if (!WX_TEXT[kind]) return d;
    const night = previewWx.get("time") === "night";
    return { ...d, state: "ok", days: d.days || [], current: { temp: Number.isFinite(parseFloat(previewWx.get("temp"))) ? parseFloat(previewWx.get("temp")) : 72, text: WX_TEXT[kind] + (night ? " (preview)" : ""), kind, night } };
  });
window.campWeather = getWeather();
