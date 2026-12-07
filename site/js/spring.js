// Sand Hill's spring: water wells up at the header's edge and runs down the right-hand margin of the page as a little stream,
// wandering between sandy banks, then disappears into a cave mouth (the Florida aquifer swallowing it again). Only the bubbles move.
// It needs room in the margin, so narrow screens don't get it. No icicles hang over where it rises.
(function () {
  "use strict";
  if (document.body.dataset.camp !== "shsr") return;
  const NS = "http://www.w3.org/2000/svg";
  const hero = document.querySelector("header.hero"), main = document.querySelector("main.wrap");
  if (!hero || !main) return;
  const node = (name, attrs) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  // A fixed pseudo-random sequence, so the stream has the same bends every time (and between redraws).
  const rnd = (i) => { const x = Math.sin(i * 91.7 + 13.1) * 43758.5453; return x - Math.floor(x); };
  let svg = null, x0 = null;

  // Icicles right over the spring would freeze it: hide the few nearest it.
  function clearIce() {
    const row = hero.querySelector(".xg-ice");
    if (!row) return;
    row.querySelectorAll("g.ice").forEach((g) => {
      const r = g.getBoundingClientRect(), over = x0 !== null && r.right > x0 - 40;
      g.classList.toggle("spring-melted", over);
      if (over) g.classList.add("gone"); // never chosen to fall or drip
    });
  }

  // A smooth path through points (Catmull-Rom as cubic Béziers).
  const smooth = (pts) => {
    let d = "M" + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      d += " C" + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + " " + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + " " +
        (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + " " + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + " " + p2[0].toFixed(1) + " " + p2[1].toFixed(1);
    }
    return d;
  };

  function build() {
    if (svg) svg.remove();
    svg = null;
    x0 = null;
    const vw = document.documentElement.clientWidth, wrap = main.getBoundingClientRect();
    const frame = vw >= 1100 ? 44 : 0; // the holiday frame covers the outer edge on wide screens
    const W = vw - wrap.right - frame;
    if (W < 70) { clearIce(); return; }
    const mid = W / 2;
    x0 = wrap.right + mid;
    const top = hero.getBoundingClientRect().bottom - wrap.top; // the header's edge, in main's coordinates
    const H = Math.max(300, main.offsetHeight * 0.74 - top) + 20;
    svg = node("svg", { class: "spring", width: W, height: H, viewBox: "0 0 " + W + " " + H, "aria-hidden": "true" });
    svg.style.left = wrap.width + "px";
    svg.style.top = top + "px";

    // The course: a centre line that wanders a little, irregularly, and a width that swells and narrows like a real run.
    const caveY = H - 34, swing = Math.min(mid - 16, 24), pts = [], widths = [];
    const N = Math.max(10, Math.round(caveY / 26));
    for (let i = 0; i <= N; i++) {
      const t = i / N, y = 6 + t * (caveY - 6);
      const drift = Math.sin(t * 7.3 + 0.6) * 0.75 + Math.sin(t * 2.1 + 1.7) * 0.25 + (rnd(i) - 0.5) * 0.35;
      pts.push([mid + drift * swing * Math.min(1, t * 5) * (1 - Math.max(0, t - 0.9) * 6), y]);
      widths.push(6 + rnd(i + 40) * 5 + (i === 0 ? 5 : 0) - t * 1.5);
    }
    // Banks: offset each side by half the width, along the line's normal (a little uneven).
    const side = (s, extra) => pts.map(([x, y], i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
      const w = widths[i] / 2 + extra + (extra ? (rnd(i * 3 + (s > 0 ? 7 : 11)) - 0.3) * extra * 1.4 : 0);
      return [x - (dy / len) * w * s, y + (dx / len) * w * s];
    });
    const body = (extra) => smooth(side(1, extra)) + " L" + smooth(side(-1, extra).reverse()).slice(1) + " Z";
    const centre = smooth(pts);

    const defs = node("defs", {});
    const grad = node("linearGradient", { id: "springWater", x1: "0", y1: "0", x2: "1", y2: "0" });
    grad.append(node("stop", { offset: "0", "stop-color": "#1f8fbf" }), node("stop", { offset: ".5", "stop-color": "#4cc0e3" }), node("stop", { offset: "1", "stop-color": "#1f8fbf" }));
    defs.append(grad);
    svg.append(defs);

    // Damp sand, then the bank, then the water.
    svg.append(node("path", { d: body(5), fill: "#e4cf9f", opacity: ".6" }));
    svg.append(node("path", { d: body(2.5), fill: "#b08a55" }));
    svg.append(node("path", { d: body(0), fill: "url(#springWater)" }));
    // A few pebbles along the banks.
    for (let i = 1; i < N; i += 2) {
      const s = rnd(i + 70) > 0.5 ? 1 : -1, p = side(s, 4)[i], r = 1.6 + rnd(i + 90) * 1.8;
      svg.append(node("ellipse", { cx: p[0].toFixed(1), cy: p[1].toFixed(1), rx: r.toFixed(1), ry: (r * 0.7).toFixed(1), fill: rnd(i + 5) > 0.5 ? "#8c7a66" : "#a39582" }));
    }
    // Glints of light on the water, uneven.
    svg.append(node("path", { d: centre, fill: "none", stroke: "#d8f6ff", "stroke-width": 1.6, "stroke-linecap": "round", "stroke-dasharray": "4 15 2 9 6 24", opacity: ".7" }));

    // Where it rises: a little spring boil at the header's edge.
    const [sx, sy] = pts[0];
    svg.append(node("ellipse", { cx: sx, cy: sy + 2, rx: widths[0] / 2 + 3, ry: 4, fill: "#64cbe8" }));
    svg.append(node("ellipse", { cx: sx - 1, cy: sy + 2, rx: 3, ry: 1.3, fill: "#e8fbff", opacity: ".8" }));
    // Bubbles: the only thing that moves. A few at the boil, and the odd one further down. (None for reduced motion: see the CSS.)
    [[sx - 3, sy + 4, 0], [sx + 2, sy + 5, 1.1], [sx, sy + 3, 2.3]].concat([3, 6, 9].filter((i) => i < N).map((i, k) => [pts[i][0] + (rnd(i + 120) - 0.5) * widths[i] * 0.6, pts[i][1], 0.6 + k * 1.3]))
      .forEach(([x, y, delay], k) => {
        const b = node("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: (k < 3 ? 1.4 : 1.1).toFixed(1), fill: "#effcff", class: "spring-bub" });
        b.style.animationDelay = delay + "s";
        b.style.animationDuration = 2.6 + rnd(k + 150) * 1.6 + "s";
        svg.append(b);
      });

    // Where it goes: down into a cave, seen from above: a dark opening ringed with rocks, the water pouring over the lip into it.
    const [cx, cy0] = pts[pts.length - 1], cy = cy0 + 12, rx = Math.min(W / 2 - 10, 20), ry = 13;
    const blob = (r1, r2, n, seed) => {
      const ring = [];
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, j = 0.82 + rnd(k + seed) * 0.3;
        ring.push([cx + Math.cos(a) * r1 * j, cy + Math.sin(a) * r2 * j]);
      }
      ring.push(ring[0], ring[1], ring[2]);
      return smooth(ring.slice(1)) + " Z";
    };
    svg.append(node("path", { d: blob(rx + 9, ry + 8, 11, 200), fill: "#8a7764", stroke: "#4a3b2e", "stroke-width": 1.4 }));
    svg.append(node("path", { d: blob(rx + 3, ry + 3, 10, 230), fill: "#5c4a3a" }));
    const hole = node("radialGradient", { id: "springCave", cx: ".5", cy: ".35", r: ".65" });
    hole.append(node("stop", { offset: "0", "stop-color": "#000" }), node("stop", { offset: ".7", "stop-color": "#140d08" }), node("stop", { offset: "1", "stop-color": "#2e2117" }));
    defs.append(hole);
    svg.append(node("path", { d: blob(rx, ry, 9, 260), fill: "url(#springCave)" }));
    // The water spilling over the lip and fading into the dark.
    const fall = node("linearGradient", { id: "springFall", x1: "0", y1: "0", x2: "0", y2: "1" });
    fall.append(node("stop", { offset: "0", "stop-color": "#4cc0e3" }), node("stop", { offset: "1", "stop-color": "#1f8fbf", "stop-opacity": "0" }));
    defs.append(fall);
    const wE = widths[N] / 2 + 1;
    svg.append(node("path", { d: "M" + (cx - wE) + " " + (cy0 - 4) + " L" + (cx + wE) + " " + (cy0 - 4) + " C" + (cx + wE) + " " + (cy + 2) + " " + (cx + 3) + " " + (cy + 6) + " " + (cx + 2) + " " + (cy + 9) + " L" + (cx - 2) + " " + (cy + 9) + " C" + (cx - 3) + " " + (cy + 6) + " " + (cx - wE) + " " + (cy + 2) + " " + (cx - wE) + " " + (cy0 - 4) + " Z", fill: "url(#springFall)" }));
    // A few loose rocks.
    [[-rx - 12, -2, 3.2], [rx + 11, 5, 2.6], [rx + 4, ry + 9, 2.2], [-rx + 2, ry + 9, 2.8]].forEach(([dx, dy, r], k) => {
      svg.append(node("ellipse", { cx: (cx + dx).toFixed(1), cy: (cy + dy).toFixed(1), rx: r, ry: (r * 0.75).toFixed(1), fill: k % 2 ? "#a39582" : "#8c7a66", stroke: "#4a3b2e", "stroke-width": 0.8 }));
    });

    main.append(svg);
    clearIce();
  }

  let t = 0;
  const later = () => { clearTimeout(t); t = setTimeout(build, 80); };
  addEventListener("resize", later);
  if (window.ResizeObserver) new ResizeObserver(later).observe(main);
  new MutationObserver(() => clearIce()).observe(hero, { childList: true });
  addEventListener("load", build);
  build();
})();
