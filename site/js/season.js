"use strict";
// Holiday decor: garland with lights and ornaments around the page (top and bottom scroll with the page, the sides stay put on wider screens),
// ornaments and lights that fit each camp, and falling snow.
// Garland, lights and ornaments: day after Thanksgiving (fourth Thursday of November) through January 7. Snow and icicles stay until the end of February.
// ?season=on, ?season=winter (snow and icicles only) or ?season=off previews it.
(function () {
  const today = new Date();
  const year = today.getFullYear();
  const thanksgiving = (y) => {
    const first = new Date(y, 10, 1).getDay(); // weekday of Nov 1
    return new Date(y, 10, 1 + ((4 - first + 7) % 7) + 21);
  };
  const day = new Date(year, today.getMonth(), today.getDate());
  const inSeason = day > thanksgiving(year) || day <= new Date(year, 0, 7);
  // Snow and icicles stay on through the end of February, after the garland comes down.
  const inWinter = inSeason || day < new Date(year, 2, 1);
  const force = new URLSearchParams(location.search).get("season");
  if (force === "off" || (force !== "on" && !inWinter)) return;
  const garlandOn = force === "on" ? true : force === "winter" ? false : inSeason;

  // A visitor can turn the decorations off (remembered on this device) and back on, from a button in the footer.
  let off = false;
  try { off = localStorage.getItem("decorations") === "off"; } catch (e) { /* storage blocked: the choice just does not stick */ }
  const addToggle = () => {
    const foot = document.querySelector("footer");
    if (!foot) return;
    const p = document.createElement("p"), b = document.createElement("button");
    p.className = "decor-toggle";
    b.type = "button";
    b.textContent = off ? "Turn on seasonal decorations" : "Turn off seasonal decorations";
    b.addEventListener("click", () => {
      try { localStorage.setItem("decorations", off ? "on" : "off"); } catch (e) { /* ignore */ }
      location.reload();
    });
    p.append(b);
    foot.append(p);
  };
  if (off && force !== "on" && force !== "winter") { addToggle(); return; }
  addToggle();
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const NS = "http://www.w3.org/2000/svg";
  const node = (name, attrs, ...kids) => {
    const e = document.createElementNS(NS, name);
    for (const key in attrs) e.setAttribute(key, attrs[key]);
    e.append(...kids);
    return e;
  };
  const MODES = { fasr: "flicker", shsr: "chase", cs: "wave", cojb: "twinkle", council: "chase" };
  const camp = MODES[document.body.dataset.camp] ? document.body.dataset.camp : "council";
  const mode = MODES[camp];

  // Ornaments, each drawn about 24 px tall with its top (where it hangs) at 0,0. Each camp has its own mix:
  //   fasr: flames, flaming arrows, blue-tailed skinks, gopher tortoises, scrub jays   shsr: sandhill cranes   cs: starfish, shells, sailboats
  //   cojb: oak leaves and lots of acorns   home: stars, council diamonds   every camp also gets pine cones
  const BIRD = "M0 14 C10 2 22 2 30 14 C38 2 50 2 60 14 C48 10 40 12 34 20 L30 24 L26 20 C20 12 12 10 0 14 Z";
  const STAR = "M0 -9 L2.6 -3 L9 -2.6 L4 1.6 L5.6 8 L0 4.6 L-5.6 8 L-4 1.6 L-9 -2.6 L-2.6 -3 Z";
  const ball = (color) => node("g", {}, node("rect", { x: -3, y: -1, width: 6, height: 3, fill: "#d9b14a" }), node("circle", { cx: 0, cy: 10, r: 8, fill: color }), node("ellipse", { cx: -3, cy: 7, rx: 2, ry: 3, fill: "#fff", opacity: 0.35 }));
  const ORNAMENTS = {
    ball,
    flame: () => node("g", {}, node("path", { d: "M0 0 C6 6 9 12 4 18 C2 20 -2 20 -4 18 C-9 12 -4 8 0 0 Z", fill: "#e8501a" }), node("path", { d: "M0 8 C3 11 4 14 2 17 C0 19 -2 17 -2 15 C-2 12 -1 10 0 8 Z", fill: "#ffd23f" })),
    arrow: () => node("g", {}, node("path", { d: "M0 0 V24", stroke: "#8a5a2b", "stroke-width": 2.5 }), node("path", { d: "M-4 19 L0 28 L4 19 Z", fill: "#cfd6da" }), node("path", { d: "M0 2 L-4.5 -2 M0 5 L-4.5 1 M0 2 L4.5 -2 M0 5 L4.5 1", stroke: "#f4efe2", "stroke-width": 2 }), node("path", { d: "M-3 -3 C-1 -10 1 -10 3 -3 C1 -5 -1 -5 -3 -3 Z", fill: "#fb9a1c" })),
    crane: () => node("g", { transform: "translate(-15 0) scale(.5)" }, node("path", { d: BIRD, fill: "#f4efe2", stroke: "#9aa7ad", "stroke-width": 2 })),
    cone: () => node("g", {}, node("path", { d: "M0 0 C8 4 9 14 0 22 C-9 14 -8 4 0 0 Z", fill: "#8a5a2b" }), node("path", { d: "M-5 7 Q0 10 5 7 M-6 12 Q0 15 6 12 M-4 17 Q0 19 4 17", stroke: "#5c3a1a", "stroke-width": 1.3, fill: "none" })),
    star: (color = "#ffd23f") => node("g", { transform: "translate(0 10)" }, node("path", { d: STAR, fill: color, stroke: "#c99a14", "stroke-width": 0.8 })),
    starfish: () => node("g", { transform: "translate(0 10) scale(1.1)" }, node("path", { d: STAR, fill: "#ff7a59", stroke: "#d4553a", "stroke-width": 1, "stroke-linejoin": "round" })),
    shell: () => node("g", {}, node("path", { d: "M0 22 C-12 16 -12 3 0 0 C12 3 12 16 0 22 Z", fill: "#f7c9a0" }), node("path", { d: "M0 22 V3 M0 22 L-7 5 M0 22 L7 5", stroke: "#d28a5a", "stroke-width": 1.2 })),
    boat: () => node("g", {}, node("path", { d: "M0 2 V15 H9 Z", fill: "#ffffff" }), node("path", { d: "M-1 4 V15 H-9 Z", fill: "#bfe6f2" }), node("path", { d: "M-11 16 H11 L7 22 H-7 Z", fill: "#8a5a2b" })),
    leaf: (color = "#f2b632") => node("g", {}, node("path", { d: "M0 0 C10 6 12 16 0 24 C-12 16 -10 6 0 0 Z", fill: color }), node("path", { d: "M0 3 V21", stroke: "#7a4b22", "stroke-width": 1, opacity: 0.6 })),
    acorn: () => node("g", {}, node("path", { d: "M-5 8 C-5 19 5 19 5 8 Z", fill: "#c68b3e" }), node("path", { d: "M-7 9 C-7 1 7 1 7 9 Z", fill: "#7a4b22" }), node("path", { d: "M0 1 V-2", stroke: "#7a4b22", "stroke-width": 2 })),
    // Florida wildlife for Flaming Arrow: a blue-tailed skink, a gopher tortoise and a scrub jay.
    skink: () => node("g", {}, node("path", { d: "M-9 12 C-17 12 -20 6 -14 4", stroke: "#3b8eea", "stroke-width": 3, "stroke-linecap": "round", fill: "none" }), node("ellipse", { cx: 0, cy: 12, rx: 11, ry: 4, fill: "#5a3a22" }), node("path", { d: "M-9 10.8 H9 M-9 13.4 H9", stroke: "#e8d9b0", "stroke-width": 1 }), node("ellipse", { cx: 12, cy: 11.5, rx: 4, ry: 3, fill: "#5a3a22" }), node("circle", { cx: 13.5, cy: 10.6, r: 0.8, fill: "#fff" }), node("path", { d: "M-4 15 L-6 19 M5 15 L7 19 M-4 9 L-6 6 M5 9 L7 6", stroke: "#5a3a22", "stroke-width": 1.5, "stroke-linecap": "round" })),
    tortoise: () => node("g", {}, node("path", { d: "M-11 17 C-11 4 11 4 11 17 Z", fill: "#8a6a3a" }), node("path", { d: "M-7 15 C-5 9 -1 8 0 7 M0 7 C1 8 5 9 7 15 M0 7 V15", stroke: "#5c4426", "stroke-width": 1.2, fill: "none" }), node("ellipse", { cx: 13, cy: 15, rx: 4, ry: 3, fill: "#b0956a" }), node("circle", { cx: 14.4, cy: 14.2, r: 0.8, fill: "#222" }), node("path", { d: "M-8 17 V20 M6 17 V20", stroke: "#b0956a", "stroke-width": 3, "stroke-linecap": "round" })),
    jay: () => node("g", {}, node("path", { d: "M-6 12 L-17 17 L-16 11 Z", fill: "#3b6fc0" }), node("ellipse", { cx: 0, cy: 13, rx: 8, ry: 6, fill: "#5b8fe0" }), node("ellipse", { cx: 1.5, cy: 15.5, rx: 6, ry: 3.4, fill: "#d8dde4" }), node("circle", { cx: 8, cy: 8, r: 4.6, fill: "#5b8fe0" }), node("path", { d: "M12 7.6 L16.5 9 L12 10.2 Z", fill: "#222" }), node("circle", { cx: 9.4, cy: 7, r: 0.9, fill: "#111" }), node("path", { d: "M-3 11 C0 8 5 10 6 14", stroke: "#3b6fc0", "stroke-width": 2, fill: "none" }), node("path", { d: "M-1 19 V22 M3 19 V22", stroke: "#444", "stroke-width": 1.2 })),
    diamond: () => node("g", {}, node("path", { d: "M0 0 L9 11 L0 22 L-9 11 Z", fill: "#0b6674", stroke: "#ffd23f", "stroke-width": 1.5 }), node("circle", { cx: 0, cy: 11, r: 2.6, fill: "#ffd23f" })),
  };
  const MIX = {
    fasr: [ORNAMENTS.flame, ORNAMENTS.skink, () => ball("#d92b2b"), ORNAMENTS.tortoise, ORNAMENTS.arrow, ORNAMENTS.jay, ORNAMENTS.cone, ORNAMENTS.flame, () => ball("#f2b632")],
    shsr: [ORNAMENTS.crane, ORNAMENTS.cone, () => ball("#e0a030"), ORNAMENTS.crane, () => ORNAMENTS.star("#ffe9a8")],
    cs: [ORNAMENTS.starfish, ORNAMENTS.shell, ORNAMENTS.cone, () => ball("#2fa8c7"), ORNAMENTS.boat, ORNAMENTS.starfish],
    cojb: [() => ORNAMENTS.leaf("#f2b632"), ORNAMENTS.acorn, ORNAMENTS.cone, ORNAMENTS.acorn, () => ball("#d6342e"), () => ORNAMENTS.leaf("#d86a2a"), ORNAMENTS.acorn, ORNAMENTS.cone],
    council: [ORNAMENTS.star, () => ball("#d92b2b"), ORNAMENTS.diamond, ORNAMENTS.cone, () => ball("#2f8f3f"), ORNAMENTS.star],
  }[camp];
  // The garland is made of plants native to each camp's own country, not generic pine:
  //   fasr (Lake Wales Ridge scrub): longleaf pine, saw palmetto, scrub oak, yaupon holly, prickly pear
  //   shsr (Brooksville sandhills): longleaf pine, wiregrass, turkey oak, holly
  //   cs (Clearwater coast): cabbage palm, sea oats, sea grape, beautyberry
  //   cojb (Odessa oak hammock): live oak with Spanish moss, southern magnolia, beautyberry, holly
  //   home: a little of each
  const CORE = "#1a3a22";
  const line = (d, color, width = 1.3) => node("path", { d, stroke: color, "stroke-width": width, fill: "none", "stroke-linecap": "round" });
  const fan = (n, spread, len, color, width) => { let d = ""; for (let k = 0; k < n; k++) { const a = ((-spread + (2 * spread * k) / (n - 1)) * Math.PI) / 180; d += "M0 0 L" + (Math.sin(a) * len).toFixed(1) + " " + (-Math.cos(a) * len).toFixed(1) + " "; } return line(d, color, width); };
  const leaf = (len, wide, color, vein) => node("g", {}, node("path", { d: "M0 0 C" + wide + " " + -len * 0.3 + " " + wide + " " + -len * 0.7 + " 0 " + -len + " C" + -wide + " " + -len * 0.7 + " " + -wide + " " + -len * 0.3 + " 0 0 Z", fill: color }), line("M0 -1 V" + (-len + 3), vein, 0.7));
  const berries = (color, pts) => node("g", {}, ...pts.map(([x, y]) => node("circle", { cx: x, cy: y, r: 2, fill: color })));
  const SPRIGS = {
    pine: (c) => node("g", {}, line("M0 0 L-4 -23 M0 0 L-1.2 -27 M0 0 L1.5 -26 M0 0 L4.5 -22", c), node("circle", { r: 1.7, fill: "#7a5a32" })),
    wire: (c) => line("M0 0 C-3 -10 -8 -16 -13 -20 M0 0 C0 -10 0 -18 2 -25 M0 0 C4 -10 8 -15 12 -18", c, 1.1),
    palmetto: (c) => fan(7, 62, 18, c, 1.8),
    sabal: (c) => node("g", {}, line("M0 0 V-24", "#5f8a37", 1.4), line("M0 -4 L-8 -10 M0 -4 L8 -10 M0 -9 L-9 -15 M0 -9 L9 -15 M0 -14 L-8 -20 M0 -14 L8 -20 M0 -19 L-5 -25 M0 -19 L5 -25", c, 1.5)),
    oats: () => node("g", {}, line("M0 0 C2 -10 4 -16 9 -23", "#b8a868", 1.1), ...[[5, -15], [7, -18.5], [9, -22], [3.5, -11.5]].map(([x, y]) => node("ellipse", { cx: x, cy: y, rx: 1.6, ry: 3, fill: "#e2d390", transform: "rotate(25 " + x + " " + y + ")" }))),
    oak: (c) => leaf(15, 6, c, "#a9c78a"),
    magnolia: (c) => node("g", {}, leaf(23, 7.5, c, "#b9d49a"), line("M2 -3 C7 -9 7 -16 1 -21", "#8a5a2b", 0.8)),
    seagrape: (c) => leaf(16, 9, c, "#b8553a"),
    beauty: () => node("g", {}, line("M0 0 C1 -6 -1 -10 0 -14", "#6b5a3a", 1), berries("#9a3fb5", [[0, -15], [2.4, -11], [-2.4, -10], [1, -6.5], [-1.4, -13.5]])),
    holly: () => node("g", {}, leaf(12, 4.5, "#2f6b3a", "#9cc08a"), berries("#d92b2b", [[2, -7], [-2, -5]])),
    pad: () => node("g", {}, node("path", { d: "M0 0 C9 -4 10 -17 0 -19 C-10 -17 -9 -4 0 0 Z", fill: "#5f9d55", stroke: "#3f7a3a", "stroke-width": 1 }), node("circle", { cx: 0, cy: -20, r: 2.6, fill: "#c2185b" })),
  };
  const GREENS = { pine: ["#2f7a43", "#4c9a52", "#6bb25a"], wire: ["#8fa24a", "#b3c25c"], palmetto: ["#2f7d3f", "#4d9a4c"], sabal: ["#3f8a43", "#5da552"], oak: ["#2a6b36", "#3f8a3f", "#5d9a4a"], magnolia: ["#1f5a30", "#2f7040"], seagrape: ["#4e8f4a", "#69a85a"] };
  const MIXPLANTS = {
    fasr: ["pine", "pine", "palmetto", "pine", "oak", "pine", "holly", "palmetto", "pine", "pad", "oak"],
    shsr: ["pine", "wire", "pine", "wire", "oak", "pine", "wire", "pine", "holly", "wire"],
    cs: ["sabal", "oats", "seagrape", "sabal", "oats", "beauty", "sabal", "seagrape", "oats"],
    cojb: ["oak", "oak", "magnolia", "oak", "beauty", "oak", "magnolia", "holly", "oak", "beauty"],
    council: ["pine", "oak", "sabal", "palmetto", "pine", "oak", "holly", "sabal", "pine"],
  }[camp];
  let strands = 0;
  // Defines each kind of sprig in a few shades, once per strand (ids are made unique per strand).
  function sprigDefs(pid) {
    const defs = node("defs", {});
    for (const kind of new Set(MIXPLANTS)) {
      const shades = GREENS[kind] || [null];
      shades.forEach((c, n) => defs.append(node("g", { id: pid + kind + n }, SPRIGS[kind](c))));
    }
    return defs;
  }

  // The garland is one continuous strand around the page: along the top (inside the header, so alert banners above it are not
  // covered), round the corners, down both sides, along the bottom and back up. On narrower screens it is just the top and bottom.
  const BASE = 24, BOTTOM = 56, R = 32; // centerline distance from the top/sides, from the bottom, and the corner radius
  const polyline = (pts, from) => pts.forEach((pt) => from.push(pt));
  function frame(w, H, full) {
    const scallop0 = w < 500 ? 120 : 170, drop = 14;
    const feats = []; // ornaments, berries, moss: placed once the strand is laid out
    // Edges of the strand, as lists of points about 3 px apart, in the direction of travel (clockwise).
    const arc = (cx, cy, a0, a1) => { const out = []; const steps = Math.max(6, Math.ceil((Math.abs(a1 - a0) * R) / 3)); for (let k = 1; k < steps; k++) { const a = a0 + ((a1 - a0) * k) / steps; out.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]); } return out; };
    function swag(x0, x1, y, dir, label) { // dir 1: sags down (top edge), -1: sags up (bottom edge); travel from x0 to x1
      const len = Math.abs(x1 - x0), n = Math.max(1, Math.round(len / scallop0)), S = len / n, out = [], step = x1 > x0 ? 1 : -1;
      for (let u = 0; u <= len; u += 3) {
        const t = (u % S) / S;
        out.push([x0 + step * u, y + dir * 4 * (1 - t) * t * drop]);
      }
      for (let k = 0; k <= n; k++) feats.push({ kind: "berry", x: x0 + step * k * S, y });
      for (let k = 0; k < n; k++) feats.push({ kind: "orn", side: label, i: k, x: x0 + step * (k + 0.5) * S, y: y + dir * drop, moss: k });
      return out;
    }
    const pts = [];
    const top = swag(full ? BASE + R : 0, full ? w - BASE - R : w, BASE, 1, "top");
    const bottom = swag(full ? w - BASE - R : w, full ? BASE + R : 0, H - BOTTOM, -1, "bottom");
    polyline(top, pts);
    if (full) {
      polyline(arc(w - BASE - R, BASE + R, -Math.PI / 2, 0), pts);
      for (let y = BASE + R; y <= H - BOTTOM - R; y += 3) pts.push([w - BASE, y]);
      for (let y = BASE + R + 90; y < H - BOTTOM - R - 40; y += 170) feats.push({ kind: "orn", side: "right", i: Math.round(y / 170), x: w - BASE - 20, y, from: [w - BASE, y] });
      polyline(arc(w - BASE - R, H - BOTTOM - R, 0, Math.PI / 2), pts);
    }
    const startBottom = pts.length;
    polyline(bottom, pts);
    if (full) {
      polyline(arc(BASE + R, H - BOTTOM - R, Math.PI / 2, Math.PI), pts);
      for (let y = H - BOTTOM - R; y >= BASE + R; y -= 3) pts.push([BASE, y]);
      for (let y = H - BOTTOM - R - 90; y > BASE + R + 40; y -= 170) feats.push({ kind: "orn", side: "left", i: Math.round(y / 170) + 3, x: BASE + 20, y, from: [BASE, y] });
      polyline(arc(BASE + R, BASE + R, Math.PI, 1.5 * Math.PI), pts);
    }
    // Where the strand breaks (top to bottom when there are no sides) is handled by drawing two separate paths.
    const parts = full ? [pts] : [pts.slice(0, startBottom), pts.slice(startBottom)];
    const svg = node("svg", { width: w, height: H, viewBox: "0 0 " + w + " " + H, class: "xg" });
    const pid = "s0-";
    svg.append(sprigDefs(pid));
    let total = 0;
    for (const part of parts) for (let k = 1; k < part.length; k++) total += Math.hypot(part[k][0] - part[k - 1][0], part[k][1] - part[k - 1][1]);
    let walked = 0, bulbs = 0, sprigs = 0;
    const lit = []; // bulbs go on top of the greenery, once it is all laid down
    for (const part of parts) {
      let d = "M" + part[0].map((v) => v.toFixed(1)).join(" ");
      for (let k = 1; k < part.length; k++) d += " L" + part[k][0].toFixed(1) + " " + part[k][1].toFixed(1);
      if (full) d += " Z";
      svg.append(node("path", { d, fill: "none", stroke: CORE, "stroke-width": 15, "stroke-linecap": "round", "stroke-linejoin": "round" }));
      // Walk along the strand: a sprig every few pixels, a bulb every so often.
      let nextSprig = 2, nextBulb = 14, pos = 0;
      for (let k = 1; k < part.length - 1; k++) {
        const a = part[k - 1], b = part[k + 1], c = part[k];
        pos += Math.hypot(c[0] - a[0], c[1] - a[1]) / 2 + (k === 1 ? 0 : 0);
        const theta = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
        const tx = b[0] - a[0], ty = b[1] - a[1], tl = Math.hypot(tx, ty) || 1;
        const nx = -ty / tl, ny = tx / tl; // toward the inside of the page
        while (pos >= nextSprig) {
          const sg = sprigs++, jit = ((sg * 7919) % 100) / 100, jit2 = ((sg * 104729) % 100) / 100;
          const kind = MIXPLANTS[sg % MIXPLANTS.length], shades = (GREENS[kind] || [null]).length, side = sg % 2 ? 1 : -1;
          svg.append(node("use", { href: "#" + pid + kind + (Math.floor(jit * 7) % shades), transform: "translate(" + c[0].toFixed(1) + " " + c[1].toFixed(1) + ") rotate(" + (theta + side * (52 + jit * 30) + 90).toFixed(0) + ") scale(" + (1.05 + jit2 * 0.55).toFixed(2) + ")" }));
          nextSprig += 3.8;
        }
        if (pos >= nextBulb) {
          const n = bulbs++, bulb = node("g", { class: "xl xl" + (n % 4) }), seed = ((n * 7919) % 100) / 100, at = (walked + pos) / total;
          if (!calm) {
            if (mode === "chase") { bulb.style.animationDuration = "1.8s"; bulb.style.animationDelay = (-n * 0.2).toFixed(2) + "s"; }
            else if (mode === "wave") { bulb.style.animationDuration = "2.6s"; bulb.style.animationDelay = (-at * 12).toFixed(2) + "s"; }
            else if (mode === "flicker") { bulb.style.animationDuration = (0.5 + seed * 0.9).toFixed(2) + "s"; bulb.style.animationDelay = (-seed * 2).toFixed(2) + "s"; }
            else { bulb.style.animationDuration = (1.2 + seed * 1.8).toFixed(2) + "s"; bulb.style.animationDelay = (-seed * 3).toFixed(2) + "s"; }
          }
          const bx = (c[0] + nx * 12).toFixed(1), by = (c[1] + ny * 12).toFixed(1);
          bulb.append(node("ellipse", { class: "xh", cx: bx, cy: by, rx: 10, ry: 12 }), node("ellipse", { cx: bx, cy: by, rx: 5, ry: 6.5 }), node("ellipse", { class: "xs", cx: (+bx - 1.5).toFixed(1), cy: (+by - 2).toFixed(1), rx: 1.6, ry: 2.4 }));
          lit.push(bulb);
          nextBulb += 28;
        }
      }
      walked += pos;
    }
    svg.append(...lit);
    // Berries where the swags meet, moss at Brorein, then ornaments on top.
    for (const f of feats) if (f.kind === "berry") svg.append(node("circle", { cx: f.x - 4, cy: f.y + 2, r: 2.6, fill: "#d92b2b" }), node("circle", { cx: f.x + 3, cy: f.y + 3, r: 2.6, fill: "#d92b2b" }), node("circle", { cx: f.x, cy: f.y - 2, r: 2.2, fill: "#f2b632" }));
    if (camp === "cojb") { // Spanish moss: long grey-green wisps draped from the strand, in clumps
      const wisp = (x, y, len, k, dx) => {
        const w = (k % 2 ? 1 : -1) * (3 + (k % 3));
        const d = dx
          ? "M" + x + " " + y + " q" + (len * 0.45) * dx + " " + w + " " + len * dx + " " + (w * 0.6 + 6)
          : "M" + x + " " + y + " c" + w + " " + len * 0.3 + " " + -w + " " + len * 0.6 + " " + w * 0.5 + " " + len;
        svg.append(node("path", { d, stroke: k % 3 ? "#aab8a4" : "#c8d1c2", "stroke-width": 2.2 + (k % 2) * 0.8, fill: "none", opacity: 0.88, "stroke-linecap": "round" }));
      };
      for (const f of feats) {
        if (f.kind !== "orn" || (f.side !== "top" && f.side !== "bottom")) continue;
        if (f.side === "bottom") continue;
        for (let m = -2; m <= 2; m++) for (let c = 0; c < 2; c++) wisp(f.x + m * 9 + c * 3 + (f.moss % 2 ? 40 : -40), f.y - drop * 0.5 + 2, 22 + ((m * 7 + c * 5 + f.i * 3 + 20) % 5) * 7, m + c + f.i);
      }
      for (const f of feats) if (f.kind === "orn" && (f.side === "left" || f.side === "right")) for (let m = 0; m < 4; m++) wisp(f.from[0] + (f.side === "left" ? 4 : -4) + m * (f.side === "left" ? 4 : -4), f.from[1] - 4 + (m % 2) * 3, 24 + ((m * 5 + f.i) % 4) * 7, m + f.i);
    }
    for (const f of feats) {
      if (f.kind !== "orn") continue;
      const art = MIX[f.i % MIX.length](), group = node("g", { transform: "translate(" + f.x.toFixed(1) + " " + f.y.toFixed(1) + ")" });
      // Bigger than before, outlined in light and shadowed, so each ornament stands out from the greenery.
      const big = node("g", { class: "xorn", transform: (f.side === "top" ? "translate(0 30) " : f.side === "bottom" ? "translate(0 -6) " : "") + "scale(" + (f.side === "top" ? 1.7 : 1.5) + ")" }, art);
      if (f.side === "top") {
        // The swaying is on its own group inside the positioned one (a CSS transform would replace the position).
        const sway = node("g", { class: "xo" }, node("path", { d: "M0 0 V30", stroke: "#e6d49a", "stroke-width": 1.2 }), big);
        const q = (salt) => { const x = Math.sin(f.i * 127.1 + salt * 311.7) * 43758.5453; return x - Math.floor(x); };
        sway.style.animationDuration = (2.6 + q(1) * 3.4).toFixed(2) + "s"; // each ornament swings at its own pace
        sway.style.animationDelay = (-q(2) * 6).toFixed(2) + "s";
        sway.style.setProperty("--a", (1.5 + q(3) * 3.5).toFixed(1) + "deg");
        group.append(sway);
      } else {
        if (f.side !== "bottom") svg.append(node("path", { d: "M" + f.from.join(" ") + " L" + f.x + " " + f.y, stroke: "#e6d49a", "stroke-width": 1.2 })); // side ornaments hang from a short tie
        group.append(big);
      }
      svg.append(group);
    }
    return svg;
  }

  // Snow piled along the bottom of the page. It builds up slowly while the page is open (still, for reduced motion).
  function drift(w) {
    const h = 46, svg = node("svg", { width: w, height: h, viewBox: "0 0 " + w + " " + h, preserveAspectRatio: "none" });
    const edge = (shift, lift) => {
      let d = "M0 " + h;
      for (let x = 0; x <= w; x += 8) d += " L" + x + " " + (lift + 7 * Math.sin(x / 70 + shift) + 4 * Math.sin(x / 23 + shift * 2) + 2 * Math.sin(x / 9 + shift)).toFixed(1);
      return d + " L" + w + " " + h + " Z";
    };
    svg.append(node("path", { d: edge(2, 24), fill: "#c9d9e6" }), node("path", { d: edge(0, 30), fill: "#f6fbff" }));
    return svg;
  }

  // Icicles hanging along the edge where the header meets the page content.
  function icicles(w) {
    const h = 62, svg = node("svg", { width: w, height: h, viewBox: "0 0 " + w + " " + h, preserveAspectRatio: "none", class: "xg-ice" });
    svg.append(node("rect", { x: 0, y: 0, width: w, height: 6, fill: "#f4faff", opacity: 1 }));
    let x = 0, k = 0;
    while (x < w) {
      const seed = ((k * 7919) % 100) / 100, seed2 = ((k * 104729) % 100) / 100;
      const bw = 12 + seed * 12, len = 14 + Math.pow(seed2, 1.5) * 28, tip = x + bw / 2 + (seed - 0.5) * 3;
      const g = node("g", { class: "ice" });
      g.dataset.tx = tip.toFixed(1);
      g.dataset.ty = (3 + len).toFixed(1);
      g.append(node("path", { d: "M" + x.toFixed(1) + " 2 L" + (x + bw).toFixed(1) + " 2 L" + tip.toFixed(1) + " " + (3 + len).toFixed(1) + " Z", fill: "#b9dcf5", stroke: "#5f9fcb", "stroke-width": 1.1, "stroke-linejoin": "round" }));
      g.append(node("path", { d: "M" + (x + bw * 0.28).toFixed(1) + " 3 L" + (x + bw * 0.45).toFixed(1) + " 3 L" + (tip - 0.5).toFixed(1) + " " + (len * 0.7).toFixed(1) + " Z", fill: "#ffffff", opacity: 0.9 }));
      svg.append(g);
      x += bw * 0.85 + 2 + seed2 * 6;
      k++;
    }
    return svg;
  }

  // Now and then an icicle works loose, drops, shatters on the way down, and a new one slowly grows back.
  const dropped = new Set(); // which icicles (by position) have already fallen
  function melt() {
    const row = document.querySelector(".xg-ice");
    if (!row || !row.animate || document.hidden) return;
    const all = [...row.querySelectorAll("g.ice:not(.gone)")].filter((g) => +g.dataset.ty > 24);
    // Never the same icicle twice until every one has had a turn.
    let fresh = all.filter((e) => !dropped.has(e.dataset.tx));
    if (!fresh.length) { dropped.clear(); fresh = all; }
    const g = fresh[Math.floor(Math.random() * fresh.length)];
    if (!g) return;
    const tx = +g.dataset.tx, ty = +g.dataset.ty;
    // It falls all the way to the bottom of the screen and breaks there. Nothing happens if the header is not in view.
    const fall = innerHeight - (row.getBoundingClientRect().top + ty) - 6;
    if (fall < 60) return;
    dropped.add(g.dataset.tx);
    g.classList.add("gone");
    g.style.transformBox = "fill-box";
    g.style.transformOrigin = "50% 0";
    const wiggle = g.animate([{ transform: "rotate(0)" }, { transform: "rotate(-4deg)" }, { transform: "rotate(4deg)" }, { transform: "rotate(-3deg)" }, { transform: "rotate(0)" }], { duration: 1400, easing: "ease-in-out" });
    wiggle.finished.then(() => {
      const drop = g.animate([{ transform: "translateY(0)" }, { transform: "translateY(" + fall + "px)" }], { duration: 450 + Math.sqrt(fall) * 28, easing: "cubic-bezier(.55,0,1,.55)", fill: "forwards" });
      return drop.finished;
    }).then(() => {
      g.style.visibility = "hidden";
      // Shatter: a few shards fly out and fade.
      const x = tx, y = ty + fall;
      for (let k = 0; k < 12; k++) {
        const sh = node("path", { d: "M0 0 L" + (6 + (k % 3) * 2) + " 2 L" + ((k % 2) * 3) + " " + (8 + (k % 4) * 2) + " Z", fill: "#b9dcf5", stroke: "#4a8fbf", "stroke-width": 1, transform: "translate(" + x + " " + y + ")" });
        row.append(sh);
        const dx = (k - 5.5) * (7 + Math.random() * 6), up = -(14 + Math.random() * 40);
        sh.animate([
          { transform: "translate(" + x + "px," + y + "px) rotate(0)", opacity: 1 },
          { transform: "translate(" + (x + dx * 0.6) + "px," + (y + up) + "px) rotate(" + (k * 40) + "deg)", opacity: 1, offset: 0.35 },
          { transform: "translate(" + (x + dx) + "px," + (y + 4 + Math.random() * 8) + "px) rotate(" + (k * 90) + "deg)", opacity: 0 },
        ], { duration: 750, easing: "ease-out", fill: "forwards" }).finished.then(() => sh.remove());
      }
      // A new icicle grows back from the top, slowly.
      setTimeout(() => {
        if (!g.isConnected) return;
        g.getAnimations().forEach((an) => an.cancel());
        g.style.visibility = "";
        g.animate([{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }], { duration: 9000, easing: "ease-out" }).finished.then(() => { g.classList.remove("gone"); g.style.transform = ""; });
      }, 1500);
    }).catch(() => {});
  }
  // Drips are for Flaming Arrow only, and only while its fire burns or the sun is out: not in rain, storms or fog, and never on the camp chooser.
  const dripsAllowed = () => document.body.dataset.camp === "fasr" && window.campKind !== undefined && !["rain", "storm", "fog"].includes(window.campKind) && !document.querySelector("header.hero > .wx-smoke");
  // Water drips from the icicles: a drop swells at the tip, lets go, and falls.
  function drip(size) {
    const row = document.querySelector(".xg-ice");
    if (!row || !row.animate || document.hidden) return;
    const all = [...row.querySelectorAll("g.ice:not(.gone)")];
    const g = all[Math.floor(Math.random() * all.length)];
    if (!g) return;
    const x = +g.dataset.tx, y = +g.dataset.ty;
    const drop = node("path", { d: "M0 -3.6 C2.6 0 3 1.6 0 3 C-3 1.6 -2.6 0 0 -3.6 Z", fill: "#a9dcff", stroke: "#5f9fcb", "stroke-width": 0.6, opacity: 0 });
    drop.style.transformBox = "fill-box";
    row.append(drop);
    const rowTop = row.getBoundingClientRect().top;
    const snow = Math.min(pile ? pile.getBoundingClientRect().top + 22 : innerHeight - 24, innerHeight - 24); // the drops land in the snow
    const sz = size || 2, fall = snow - (rowTop + y);
    if (fall < 30) { drop.remove(); return; }
    drop.animate([
      { transform: "translate(" + x + "px," + (y - 1) + "px) scale(.3)", opacity: 0 },
      { transform: "translate(" + x + "px," + (y + 1) + "px) scale(" + sz + ")", opacity: 1, offset: 0.5, easing: "ease-in" },
      { transform: "translate(" + x + "px," + (y + 1 + fall) + "px) scale(" + sz * 0.8 + "," + sz * 1.6 + ")", opacity: 0 },
    ], { duration: 500 + Math.sqrt(fall) * 60 }).finished.then(() => drop.remove(), () => drop.remove());
  }
  if (!calm) {
    (function next() { setTimeout(() => { melt(); next(); }, 5000 + Math.random() * 9000); })();
    (function again() { setTimeout(() => { if (dripsAllowed()) { const n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) setTimeout(() => drip(1.8 + Math.random() * 1.2), i * 140); } again(); }, 250 + Math.random() * 450); })();
  }

  let frameBox = null, pile = null, builtFor = "";
  function build() {
    const w = Math.max(document.documentElement.clientWidth, 320), full = w >= 1100;
    const hero = document.querySelector("header.hero"), top = hero ? hero.offsetTop : 0;
    const H = Math.max(document.documentElement.scrollHeight - top, 400);
    const key = [w, H, top].join(",");
    if (key === builtFor) return;
    builtFor = key;
    if (frameBox) frameBox.remove();
    if (pile) pile.remove();
    frameBox = document.createElement("div");
    frameBox.className = "xmas-lights xmas-frame";
    frameBox.dataset.camp = camp;
    frameBox.dataset.mode = mode;
    frameBox.setAttribute("aria-hidden", "true");
    frameBox.style.top = top + "px";
    frameBox.style.height = H + "px";
    document.querySelectorAll(".xg-ice").forEach((e) => e.remove());
    if (hero) hero.append(icicles(w)); // inside the header, so they move with its edge exactly (CSS positions them)
    if (garlandOn) frameBox.append(frame(w, H, full));
    pile = document.createElement("div");
    pile.className = "xmas-drift" + (calm ? "" : " grow");
    pile.setAttribute("aria-hidden", "true");
    pile.append(drift(w));
    document.body.append(frameBox, pile);
  }
  document.documentElement.classList.add(garlandOn ? "xmas" : "winter");
  build();
  // Page height changes as sections open and content loads: lay the strand out again, once things settle.
  let later = 0;
  const settle = () => { place(); clearTimeout(later); later = setTimeout(build, 350); };
  // The top of the strand follows the header immediately (before the next paint), so it does not lag when the storm banner
  // appears; the full layout is redone a moment later.
  function place() {
    const hero = document.querySelector("header.hero");
    if (!hero || !frameBox) return;
    frameBox.style.top = hero.offsetTop + "px";
  }
  addEventListener("resize", settle);
  if (window.ResizeObserver) { const ro = new ResizeObserver(settle); ro.observe(document.body); const h = document.querySelector("header.hero"); if (h) ro.observe(h); }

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
