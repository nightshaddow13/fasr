"use strict";
// Holiday overlay: string lights along the top of the page and falling snow.
// Shown from the day after Thanksgiving (fourth Thursday of November) through January 7. ?season=on or ?season=off previews it.
(function () {
  const today = new Date();
  const year = today.getFullYear();
  const thanksgiving = (y) => {
    const first = new Date(y, 10, 1).getDay(); // weekday of Nov 1
    return new Date(y, 10, 1 + ((4 - first + 7) % 7) + 21);
  };
  const day = new Date(year, today.getMonth(), today.getDate());
  const inSeason = day > thanksgiving(year) || day <= new Date(year, 0, 7);
  const force = new URLSearchParams(location.search).get("season");
  if (force === "off" || (force !== "on" && !inSeason)) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Lights: a drooping wire with bulbs, drawn once across the top of the page (not fixed, so it scrolls away).
  const NS = "http://www.w3.org/2000/svg";
  const node = (name, attrs) => {
    const e = document.createElementNS(NS, name);
    for (const key in attrs) e.setAttribute(key, attrs[key]);
    return e;
  };
  // Each camp has its own string: colors (palettes in notices.css) and how it moves.
  //   fasr: flame colors that flicker   shsr: warm lights chasing along the wire
  //   cs: blue and white in a rolling wave   cojb: red, green and gold twinkling   home: bright colors chasing
  const MODES = { fasr: "flicker", shsr: "chase", cs: "wave", cojb: "twinkle", council: "chase" };
  const camp = MODES[document.body.dataset.camp] ? document.body.dataset.camp : "council";
  const strip = document.createElement("div");
  strip.className = "xmas-lights";
  strip.dataset.camp = camp;
  strip.dataset.mode = MODES[camp];
  strip.setAttribute("aria-hidden", "true");
  const SWAG = 90, DROOP = 12;
  const build = () => {
    const w = Math.max(document.documentElement.clientWidth, 320), count = Math.ceil(w / SWAG);
    const svg = node("svg", { width: w, height: 36, viewBox: "0 0 " + w + " 36" });
    const sag = (x) => 4 + DROOP * Math.sin(((x % SWAG) / SWAG) * Math.PI);
    let wire = "M0 4";
    for (let i = 0; i < count; i++) wire += " Q" + (i * SWAG + SWAG / 2) + " " + (4 + DROOP * 2) + " " + (i + 1) * SWAG + " 4";
    svg.append(node("path", { d: wire, fill: "none", stroke: "#1f3a2a", "stroke-width": 2 }));
    for (let x = 14, n = 0; x < w; x += 30, n++) {
      const y = sag(x) + 3, bulb = node("g", { class: "xl xl" + (n % 4) });
      const seed = (n * 7919) % 100 / 100; // fixed per bulb so a resize does not reshuffle the lights
      if (!calm) {
        const mode = MODES[camp];
        if (mode === "chase") { bulb.style.animationDuration = "1.8s"; bulb.style.animationDelay = (-n * 0.2).toFixed(2) + "s"; }
        else if (mode === "wave") { bulb.style.animationDuration = "2.6s"; bulb.style.animationDelay = (-(x / w) * 2.6 * 1.5).toFixed(2) + "s"; }
        else if (mode === "flicker") { bulb.style.animationDuration = (0.5 + seed * 0.9).toFixed(2) + "s"; bulb.style.animationDelay = (-seed * 2).toFixed(2) + "s"; }
        else { bulb.style.animationDuration = (1.2 + seed * 1.8).toFixed(2) + "s"; bulb.style.animationDelay = (-seed * 3).toFixed(2) + "s"; }
      }
      bulb.append(node("rect", { x: x - 2, y: y - 2, width: 4, height: 4, fill: "#2c2c2c" }), node("ellipse", { cx: x, cy: y + 6, rx: 4, ry: 5.5 }));
      svg.append(bulb);
    }
    strip.replaceChildren(svg);
  };
  build();
  let width = innerWidth;
  addEventListener("resize", () => { if (innerWidth !== width) { width = innerWidth; build(); } });
  document.documentElement.classList.add("xmas");
  document.body.append(strip);

  if (calm) return;
  // Snow: slow flakes on a canvas that never takes clicks.
  const canvas = document.createElement("canvas");
  canvas.className = "xmas-snow";
  canvas.setAttribute("aria-hidden", "true");
  document.body.append(canvas);
  const ctx = canvas.getContext("2d");
  let w = 0, h = 0, flakes = [];
  const size = () => {
    w = canvas.width = innerWidth;
    h = canvas.height = innerHeight;
    const want = Math.round(Math.min(90, Math.max(30, w / 14)));
    while (flakes.length < want) flakes.push({ x: Math.random() * w, y: Math.random() * h, r: 1 + Math.random() * 2.6, s: 0.4 + Math.random() * 0.9, p: Math.random() * 6.28 });
    flakes.length = want;
  };
  size();
  addEventListener("resize", size);
  let t = 0;
  (function frame() {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(255,255,255,.85)";
    t += 0.01;
    for (const f of flakes) {
      f.y += f.s;
      f.x += Math.sin(t + f.p) * 0.4;
      if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, 6.28);
      ctx.fill();
    }
    requestAnimationFrame(frame);
  })();
})();
