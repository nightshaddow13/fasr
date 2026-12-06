"use strict";
// Holiday decor: garland with lights and ornaments around the page (top and bottom scroll with the page, the sides stay put on wider screens),
// ornaments and lights that fit each camp, and falling snow.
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

  // One strand of garland along a side. sign: which way it sags (into the page).
  // Positions along it are given as (u, v): u along the edge, v out from the edge.
  function garland(side, length, thick, { scallop, drop, ornaments, hang, tie }) {
    const horizontal = side === "top" || side === "bottom";
    const sign = side === "top" || side === "left" ? 1 : -1;
    const base = 24;
    const at = (u, v) => { const o = side === "top" || side === "left" ? base + v : thick - base - v; return horizontal ? [u, o] : [o, u]; };
    const w = horizontal ? length : thick, h = horizontal ? thick : length;
    const svg = node("svg", { width: w, height: h, viewBox: "0 0 " + w + " " + h, class: "xg" });
    const count = Math.ceil(length / scallop);
    let d = "M" + at(0, 0).join(" ");
    for (let i = 0; i < count; i++) d += " Q" + at(i * scallop + scallop / 2, drop * 2).join(" ") + " " + at((i + 1) * scallop, 0).join(" ");
    // A thick rope of native greenery: a dark core, then sprigs fanned out on both sides along the strand.
    const pid = "s" + strands++ + "-";
    svg.append(sprigDefs(pid), node("path", { d, fill: "none", stroke: CORE, "stroke-width": 13, "stroke-linecap": "round" }));
    for (let u = 2, n = 0; u < length - 2; u += 6.5, n++) {
      const t = (u % scallop) / scallop, v = 4 * (1 - t) * t * drop, slope = (4 * drop * (1 - 2 * t)) / scallop;
      const [x, y] = at(u, v);
      const tx = horizontal ? 1 : sign * slope, ty = horizontal ? sign * slope : 1;
      const theta = (Math.atan2(ty, tx) * 180) / Math.PI;
      const side = n % 2 ? 1 : -1, jit = ((n * 7919) % 100) / 100, jit2 = ((n * 104729) % 100) / 100;
      const kind = MIXPLANTS[n % MIXPLANTS.length], shades = (GREENS[kind] || [null]).length;
      svg.append(node("use", { href: "#" + pid + kind + (Math.floor(jit * 7) % shades), transform: "translate(" + x.toFixed(1) + " " + y.toFixed(1) + ") rotate(" + (theta + side * (52 + jit * 30) + 90).toFixed(0) + ") scale(" + (0.85 + jit2 * 0.4).toFixed(2) + ")" }));
    }
    // Spanish moss draped from the live oaks at Brorein.
    if (camp === "cojb") {
      for (let i = 0; i < count; i++) {
        const u = i * scallop + scallop * (0.3 + 0.4 * (i % 2)), [x, y] = at(u, 4 * 0.5 * 0.5 * drop);
        const out = (n) => (horizontal ? [x + n[0], y + n[1] * sign] : [x + n[1] * sign, y + n[0]]);
        const p = [[0, 0], [-3, 7], [3, 14], [-1, 22], [-4, 30], [0, 38]].map(out);
        svg.append(node("path", { d: "M" + p[0].join(" ") + " C" + p[1].join(" ") + " " + p[2].join(" ") + " " + p[3].join(" ") + " S" + p[4].join(" ") + " " + p[5].join(" "), stroke: "#b9c1b6", "stroke-width": 2.2, fill: "none", opacity: 0.85, "stroke-linecap": "round" }));
      }
    }
    const sagAt = (u) => { const t = (u % scallop) / scallop; return 4 * (1 - t) * t * drop; };
    // Berries and a small bow where the swags meet.
    for (let i = 0; i <= count; i++) {
      const [x, y] = at(i * scallop, 0);
      svg.append(node("circle", { cx: x - 4, cy: y + 2, r: 2.6, fill: "#d92b2b" }), node("circle", { cx: x + 3, cy: y + 3, r: 2.6, fill: "#d92b2b" }), node("circle", { cx: x, cy: y - 2, r: 2.2, fill: "#f2b632" }));
    }
    // Ornaments at the low point of each swag: hung on a string at the top, set on the strand elsewhere.
    if (ornaments) {
      for (let i = 0; i < count; i++) {
        const u = i * scallop + scallop / 2, [x, y] = at(u, tie || drop);
        const art = MIX[i % MIX.length]();
        const group = node("g", { class: "xo", transform: "translate(" + x + " " + y + ")" });
        if (hang) {
          group.append(node("path", { d: "M0 0 V" + hang, stroke: "#c9b27a", "stroke-width": 1 }));
          art.setAttribute("transform", (art.getAttribute("transform") || "") + " translate(0 " + hang + ")");
        } else if (tie) {
          // Straight side garland: each ornament hangs from a short tie, down beside the strand.
          const [x0, y0] = at(u, 0);
          svg.append(node("path", { d: "M" + x0 + " " + y0 + " L" + x + " " + y, stroke: "#c9b27a", "stroke-width": 1 }));
        } else art.setAttribute("transform", (art.getAttribute("transform") || "") + " translate(0 " + -5 * sign + ") scale(.8)");
        group.append(art);
        svg.append(group);
      }
    }
    // String lights run along the strand between the ornaments.
    for (let u = 16, n = 0; u < length - 8; u += 26, n++) {
      const [x, y] = at(u, sagAt(u) + 4 * sign * 0);
      const bulb = node("g", { class: "xl xl" + (n % 4) });
      const seed = ((n * 7919) % 100) / 100; // fixed per bulb so a resize does not reshuffle the lights
      if (!calm) {
        if (mode === "chase") { bulb.style.animationDuration = "1.8s"; bulb.style.animationDelay = (-n * 0.2).toFixed(2) + "s"; }
        else if (mode === "wave") { bulb.style.animationDuration = "2.6s"; bulb.style.animationDelay = (-(u / length) * 3.9).toFixed(2) + "s"; }
        else if (mode === "flicker") { bulb.style.animationDuration = (0.5 + seed * 0.9).toFixed(2) + "s"; bulb.style.animationDelay = (-seed * 2).toFixed(2) + "s"; }
        else { bulb.style.animationDuration = (1.2 + seed * 1.8).toFixed(2) + "s"; bulb.style.animationDelay = (-seed * 3).toFixed(2) + "s"; }
      }
      const out = horizontal ? [0, 12 * sign] : [12 * sign, 0];
      bulb.append(node("ellipse", { cx: x + out[0], cy: y + out[1], rx: 3.6, ry: 4.8 }));
      svg.append(bulb);
    }
    return svg;
  }

  const wrap = (cls, svg) => {
    const box = document.createElement("div");
    box.className = "xmas-lights " + cls;
    box.dataset.camp = camp;
    box.dataset.mode = mode;
    box.setAttribute("aria-hidden", "true");
    box.append(svg);
    return box;
  };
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

  const parts = [];
  function build() {
    parts.forEach((p) => p.remove());
    parts.length = 0;
    const w = Math.max(document.documentElement.clientWidth, 320), wide = innerWidth >= 700;
    const scallop = w < 500 ? 120 : 170;
    const top = wrap("xg-top", garland("top", w, 86, { scallop, drop: 14, ornaments: true, hang: 22 }));
    const bottom = wrap("xg-bottom", garland("bottom", w, 72, { scallop, drop: 12, ornaments: true, hang: 0 }));
    const pile = document.createElement("div");
    pile.className = "xmas-drift" + (calm ? "" : " grow");
    pile.setAttribute("aria-hidden", "true");
    pile.append(drift(w));
    parts.push(top, bottom, pile);
    if (wide) {
      const side = (name) => wrap("xg-side xg-" + name, garland(name, innerHeight, 58, { scallop: 170, drop: 0, ornaments: true, hang: 0, tie: 20 }));
      parts.push(side("left"), side("right"));
    }
    // The top garland hangs inside the header, so alert banners above the header are not covered.
    const hero = document.querySelector("header.hero");
    (hero || document.body).append(top);
    document.body.append(...parts.filter((x) => x !== top));
  }
  document.documentElement.classList.add("xmas");
  build();
  let width = innerWidth, height = innerHeight;
  addEventListener("resize", () => { if (innerWidth !== width || Math.abs(innerHeight - height) > 120) { width = innerWidth; height = innerHeight; build(); } });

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
