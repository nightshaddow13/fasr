// Sand Hill's spring, as a cutaway through the limestone down the right-hand margin (the Florida aquifer under the camp).
// Water seeps in through a crack at the header's edge and runs down through a chain of cavern chambers: each has a pool on its floor
// and stalactites on its roof, and the water spills from pool to pool through narrow falls, then away down a dark tunnel.
// Moving: the falls, rings where they land, drips from the stalactites. It needs room in the margin; no icicles hang over it.
(function () {
  "use strict";
  if (document.body.dataset.camp !== "shsr") return;
  const NS = "http://www.w3.org/2000/svg";
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hero = document.querySelector("header.hero"), main = document.querySelector("main.wrap");
  if (!hero || !main) return;
  const node = (name, attrs) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  // A fixed pseudo-random sequence, so the cave is the same shape every time (and between redraws).
  const rnd = (i) => { const x = Math.sin(i * 91.7 + 13.1) * 43758.5453; return x - Math.floor(x); };
  const f = (n) => n.toFixed(1);
  let svg = null, x0 = null;

  // Icicles over the cave would be odd: hide those over it.
  function clearIce() {
    const row = hero.querySelector(".xg-ice");
    if (!row) return;
    row.querySelectorAll("g.ice").forEach((g) => {
      const r = g.getBoundingClientRect(), over = x0 !== null && r.right > x0 - 6; // from the rock to the page edge
      g.classList.toggle("spring-melted", over);
      if (over) g.classList.add("gone"); // never chosen to fall or drip
    });
  }

  // A smooth closed or open path through points (Catmull-Rom as cubic Béziers).
  const smooth = (pts, closed) => {
    const p = closed ? [pts[pts.length - 1], ...pts, pts[0], pts[1]] : [pts[0], ...pts, pts[pts.length - 1]];
    let d = "M" + f(p[1][0]) + " " + f(p[1][1]);
    for (let i = 1; i < p.length - 2; i++) {
      const [a, b, c, e] = [p[i - 1], p[i], p[i + 1], p[i + 2]];
      d += " C" + f(b[0] + (c[0] - a[0]) / 6) + " " + f(b[1] + (c[1] - a[1]) / 6) + " " + f(c[0] - (e[0] - b[0]) / 6) + " " + f(c[1] - (e[1] - b[1]) / 6) + " " + f(c[0]) + " " + f(c[1]);
    }
    return d + (closed ? " Z" : "");
  };
  // An irregular rounded blob (a chamber), as points around a centre.
  const blob = (cx, cy, rx, ry, n, seed) => Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2, j = 0.84 + rnd(k + seed) * 0.26;
    return [cx + Math.cos(a) * rx * j, cy + Math.sin(a) * ry * j];
  });

  function build() {
    if (svg) svg.remove();
    svg = null;
    x0 = null;
    const vw = document.documentElement.clientWidth, wrap = main.getBoundingClientRect();
    const frame = vw >= 1100 ? 40 : 0; // the holiday frame covers the outer edge on wide screens
    const W = Math.min(150, vw - wrap.right - frame + 10);
    if (W < 84) { clearIce(); return; }
    x0 = wrap.right - 10;
    const top = hero.getBoundingClientRect().bottom - wrap.top; // the header's edge, in main's coordinates
    const H = Math.max(340, main.offsetHeight * 0.8 - top);
    svg = node("svg", { class: "spring", width: W, height: H, viewBox: "0 0 " + W + " " + H, "aria-hidden": "true" });
    svg.style.left = wrap.width - 10 + "px";
    svg.style.top = top + "px";
    const defs = node("defs", {});
    svg.append(defs);
    const grad = (id, type, attrs, stops) => {
      const g = node(type, Object.assign({ id }, attrs));
      stops.forEach(([o, c, a]) => g.append(node("stop", { offset: o, "stop-color": c, "stop-opacity": a === undefined ? 1 : a })));
      defs.append(g);
      return "url(#" + id + ")";
    };
    const rockFill = grad("cvRock", "linearGradient", { x1: 0, y1: 0, x2: 1, y2: 0 }, [[0, "#d8c095", 0], [0.18, "#d1b583"], [1, "#b8955f"]]);
    const darkFill = grad("cvDark", "radialGradient", { cx: 0.5, cy: 0.42, r: 0.62 }, [[0, "#1a120c"], [0.75, "#2a1d14"], [1, "#4a3424"]]);
    const waterFill = grad("cvWater", "linearGradient", { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, "#4cc0e3"], [1, "#16608a"]]);
    const fallFill = grad("cvFall", "linearGradient", { x1: 0, y1: 0, x2: 1, y2: 0 }, [[0, "#2a9fd0"], [0.5, "#9fe3f5"], [1, "#2a9fd0"]]);

    // The limestone: a band down the margin whose inner edge is ragged and fades into the page.
    const edge = [];
    for (let y = 0, i = 0; y <= H; y += 22, i++) edge.push([10 + rnd(i + 300) * 12, y]);
    svg.append(node("path", { d: "M" + W + " 0 L" + f(edge[0][0]) + " 0 " + smooth(edge).replace(/^M[^C]*/, "") + " L" + W + " " + H + " Z", fill: rockFill }));
    // Layers in the rock, and a few fossils/pits.
    for (let y = 30, i = 0; y < H; y += 38 + rnd(i + 330) * 26, i++) {
      svg.append(node("path", { d: "M" + f(16 + rnd(i + 340) * 10) + " " + f(y) + " q" + f(W * 0.3) + " " + f((rnd(i + 350) - 0.5) * 10) + " " + f(W * 0.85) + " " + f((rnd(i + 360) - 0.5) * 8), fill: "none", stroke: "#a3804d", "stroke-width": 1, opacity: 0.45 }));
      svg.append(node("circle", { cx: f(24 + rnd(i + 370) * (W - 34)), cy: f(y + 14), r: f(1 + rnd(i + 380) * 1.4), fill: "#9c7a49", opacity: 0.6 }));
    }

    // The chambers, stepping down the band and a little side to side.
    const n = Math.max(2, Math.floor((H - 40) / 150)), step = (H - 40) / n, cw = (W - 22) / 2;
    const rooms = [];
    for (let k = 0; k < n; k++) {
      const cx = 12 + W / 2 + (k % 2 ? -1 : 1) * Math.min(10, W * 0.07), cy = 40 + step * k + step * 0.5;
      rooms.push({ cx, cy, rx: cw * (0.82 + rnd(k + 400) * 0.14), ry: Math.min(54, step * 0.34) * (0.85 + rnd(k + 410) * 0.25), lip: k % 2 ? -1 : 1 });
    }
    // Cracks joining them: from the surface to the first chamber, each pool's lip to the next roof, and the last one out through a tunnel.
    const cracks = [];
    const r0 = rooms[0];
    cracks.push([[r0.cx - r0.lip * 6, -2], [r0.cx - r0.lip * 9, r0.cy * 0.45], [r0.cx - r0.lip * 4, r0.cy - r0.ry * 0.8]]);
    for (let k = 0; k < n - 1; k++) {
      const a = rooms[k], b = rooms[k + 1], lx = a.cx + a.lip * a.rx * 0.72;
      cracks.push([[lx, a.cy + a.ry * 0.35], [lx + a.lip * 3, (a.cy + a.ry + b.cy - b.ry) / 2], [b.cx + a.lip * b.rx * 0.45, b.cy - b.ry * 0.75]]);
    }
    const last = rooms[n - 1];
    const tunnel = [[last.cx + last.rx * 0.6, last.cy + last.ry * 0.45], [last.cx + last.rx + 8, last.cy + last.ry * 0.75], [W + 4, last.cy + last.ry * 0.9]];
    cracks.forEach((c) => svg.append(node("path", { d: smooth(c), fill: "none", stroke: "#2a1d14", "stroke-width": 9, "stroke-linecap": "round" })));
    svg.append(node("path", { d: smooth(tunnel), fill: "none", stroke: "#2a1d14", "stroke-width": 20, "stroke-linecap": "round" }));

    rooms.forEach((r, k) => {
      const pts = blob(r.cx, r.cy, r.rx, r.ry, 11, k * 17 + 20), shape = smooth(pts, true), id = "cvRoom" + k;
      const clip = node("clipPath", { id }); clip.append(node("path", { d: shape })); defs.append(clip);
      svg.append(node("path", { d: shape, fill: darkFill, stroke: "#7a5a36", "stroke-width": 2.2 }));
      // The pool on its floor, level.
      const level = r.cy + r.ry * 0.3;
      const g = node("g", { "clip-path": "url(#" + id + ")" });
      g.append(node("rect", { x: 0, y: f(level), width: W, height: f(r.ry + 10), fill: waterFill, opacity: 0.92 }));
      g.append(node("rect", { x: 0, y: f(level - 0.8), width: W, height: 1.8, fill: "#c9f3ff", opacity: 0.85 }));
      // Stalagmites rising from the floor at the pool's edges.
      [-0.62, 0.66].forEach((s, j) => {
        const bx = r.cx + s * r.rx, hgt = 7 + rnd(k * 5 + j + 500) * 7;
        g.append(node("path", { d: "M" + f(bx - 5) + " " + f(r.cy + r.ry) + " Q" + f(bx - 1) + " " + f(r.cy + r.ry - hgt) + " " + f(bx) + " " + f(r.cy + r.ry - hgt - 2) + " Q" + f(bx + 1) + " " + f(r.cy + r.ry - hgt) + " " + f(bx + 5) + " " + f(r.cy + r.ry) + " Z", fill: "#a8875a" }));
      });
      svg.append(g);
      // Stalactites hanging from the roof.
      const tips = [];
      for (let j = 0; j < 5; j++) {
        const t = (j + 0.6 + rnd(k * 9 + j + 600) * 0.6) / 6.2, sx = r.cx - r.rx * 0.78 + t * r.rx * 1.56;
        const roof = r.cy - r.ry * Math.sqrt(Math.max(0, 1 - Math.pow((sx - r.cx) / r.rx, 2))) * 0.9;
        const len = 6 + rnd(k * 9 + j + 650) * Math.min(16, r.ry * 0.45), w = 2.4 + rnd(k * 9 + j + 700) * 2;
        svg.append(node("path", { d: "M" + f(sx - w) + " " + f(roof - 3) + " Q" + f(sx - w * 0.3) + " " + f(roof + len * 0.6) + " " + f(sx) + " " + f(roof + len) + " Q" + f(sx + w * 0.3) + " " + f(roof + len * 0.6) + " " + f(sx + w) + " " + f(roof - 3) + " Z", fill: "#bf9d69" }));
        tips.push([sx, roof + len, level]);
      }
      r.tips = tips;
      r.level = level;
    });

    // Water in the cracks: falling, and the stream out through the tunnel.
    const flow = (d, width, cls) => {
      svg.append(node("path", { d, fill: "none", stroke: fallFill, "stroke-width": width, "stroke-linecap": "round", opacity: 0.95 }));
      svg.append(node("path", { d, fill: "none", stroke: "#e8fbff", "stroke-width": Math.max(1, width * 0.35), "stroke-linecap": "round", "stroke-dasharray": "3 9 6 14", class: cls }));
    };
    cracks.forEach((c) => flow(smooth(c), 3.4, "cv-fall"));
    flow(smooth([[last.cx + last.rx * 0.55, last.level + 2], ...tunnel.slice(1)]), 6, "cv-run");

    if (!calm) {
      // Rings where each fall lands in a pool.
      cracks.forEach((c, k) => {
        const r = rooms[k], [lx] = c[c.length - 1];
        for (let j = 0; j < 2; j++) {
          const ring = node("ellipse", { cx: f(lx), cy: f(r.level + 1), rx: 7, ry: 1.8, fill: "none", stroke: "#e8fbff", "stroke-width": 1, class: "cv-ring" });
          ring.style.animationDelay = j * 0.8 + rnd(k + 800) * 0.6 + "s";
          svg.append(ring);
        }
      });
      // Now and then a drop falls from a stalactite into the pool below.
      rooms.forEach((r, k) => r.tips.filter((_, j) => j % 2 === 0).forEach(([sx, sy, ly], j) => {
        if (ly - sy < 6) return;
        const drop = node("ellipse", { cx: f(sx), cy: f(sy), rx: 1.1, ry: 1.6, fill: "#c9f3ff", class: "cv-drip" });
        drop.style.setProperty("--fall", f(ly - sy) + "px");
        drop.style.animationDelay = rnd(k * 7 + j + 900) * 5 + "s";
        drop.style.animationDuration = 4 + rnd(k * 7 + j + 950) * 4 + "s";
        svg.append(drop);
      }));
    }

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
