// Sand Hill's spring: water pours out of the pool at the header's edge and runs down the right-hand margin of the page in a rock
// channel, through a few small pools, then turns and flows away to the right (the Florida aquifer feeding its springs).
// It needs room in the margin, so narrow screens only get the pool. No icicles hang over the spring.
(function () {
  "use strict";
  if (document.body.dataset.camp !== "shsr") return;
  const NS = "http://www.w3.org/2000/svg";
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hero = document.querySelector("header.hero"), main = document.querySelector("main.wrap"), sink = document.querySelector(".sink");
  if (!hero || !main || !sink) return;
  const node = (name, attrs) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  let svg = null, x0 = null;

  // Icicles over the spring would freeze it: hide the ones from the pool rightwards.
  function clearIce() {
    const row = hero.querySelector(".xg-ice");
    if (!row || x0 === null) return;
    row.querySelectorAll("g.ice").forEach((g) => {
      const r = g.getBoundingClientRect();
      const over = r.right > x0 - 150; // from under the pool rightwards
      g.classList.toggle("spring-melted", over);
      if (over) g.classList.add("gone"); // never chosen to fall or drip
    });
  }

  function build() {
    if (svg) svg.remove();
    svg = null;
    const vw = document.documentElement.clientWidth;
    const wrap = main.getBoundingClientRect();
    const frame = vw >= 1100 ? 44 : 0; // the holiday frame covers the outer edge on wide screens
    const gutter = vw - wrap.right - frame;
    const wide = gutter >= 70;
    sink.classList.toggle("spring-wide", wide);
    if (!wide) { sink.style.left = ""; sink.style.right = ""; x0 = sink.getBoundingClientRect().left + 43; clearIce(); return; }
    const cx = wrap.right + Math.min(gutter / 2, 60); // the stream's centre line, in page x
    x0 = cx;
    // Line the pool up so its waterfall drops straight into the channel (the drop is 43px from the pool element's left).
    sink.style.right = "auto";
    sink.style.left = cx - hero.getBoundingClientRect().left - 43 + "px";

    const top = hero.getBoundingClientRect().bottom - wrap.top; // the header's edge, in main's coordinates
    const H = Math.max(260, main.offsetHeight * 0.72 - top);
    const W = gutter, left = cx - wrap.left - W / 2;
    svg = node("svg", { class: "spring", width: W, height: H + 30, viewBox: "0 0 " + W + " " + (H + 30), "aria-hidden": "true" });
    svg.style.left = left + "px";
    svg.style.top = top + "px";

    // A winding course down the margin, then a bend out to the right.
    const amp = Math.min(W / 2 - 16, 16), mid = W / 2, end = H - 30;
    let d = "M" + mid + " 0";
    const pools = [];
    for (let y = 0, i = 0; y < end; y += 60, i++) {
      const y2 = Math.min(y + 60, end), side = i % 2 ? -1 : 1;
      d += " C" + (mid + side * amp) + " " + (y + 20) + " " + (mid + side * amp) + " " + (y2 - 20) + " " + mid + " " + y2;
      if (i % 2 && y2 < end - 20) pools.push([mid + side * amp * 0.75, y + 30]);
    }
    d += " C" + mid + " " + (end + 22) + " " + (mid + 10) + " " + (H + 8) + " " + (W + 30) + " " + (H + 8);
    const wall = node("path", { d, fill: "none", stroke: "#5b3a24", "stroke-width": 20, "stroke-linecap": "round", "stroke-linejoin": "round" });
    const bed = node("path", { d, fill: "none", stroke: "#c9a66b", "stroke-width": 15, "stroke-linecap": "round", "stroke-linejoin": "round" });
    const water = node("path", { d, fill: "none", stroke: "#2aa3d6", "stroke-width": 10, "stroke-linecap": "round", "stroke-linejoin": "round" });
    const shine = node("path", { d, fill: "none", stroke: "#bff1fb", "stroke-width": 2.5, "stroke-linecap": "round", "stroke-dasharray": "7 12", class: "spring-flow" });
    svg.append(wall, bed);
    pools.forEach(([x, y]) => svg.append(node("ellipse", { cx: x, cy: y, rx: 13, ry: 10, fill: "#5b3a24" }), node("ellipse", { cx: x, cy: y, rx: 10, ry: 7.5, fill: "#c9a66b" })));
    svg.append(water);
    pools.forEach(([x, y]) => svg.append(node("ellipse", { cx: x, cy: y, rx: 8, ry: 5.5, fill: "#52c9e6" })));
    svg.append(shine);
    if (!calm) pools.forEach(([x, y], i) => {
      const b = node("circle", { cx: x - 2, cy: y + 2, r: 1.6, fill: "#e8fbff", class: "spring-bub" });
      b.style.animationDelay = i * 0.8 + "s";
      svg.append(b);
    });
    main.append(svg);
    clearIce();
  }

  let t = 0;
  const later = () => { clearTimeout(t); t = setTimeout(build, 80); };
  addEventListener("resize", later);
  if (window.ResizeObserver) new ResizeObserver(later).observe(main);
  new MutationObserver(() => clearIce()).observe(hero, { childList: true, subtree: false });
  addEventListener("load", build);
  build();
})();
