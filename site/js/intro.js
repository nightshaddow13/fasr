"use strict";
// Opening animation: the logo starts centered with the page's artwork (flames, marsh, waves, oaks or bridge),
// then glides to its place in the header. Plays on every page load, except links straight to a section such as #emergency. A tap, click or key press skips it (the click does not reach the page behind). Off for visitors who ask for reduced motion.
(function () {
  const HOLD = document.body.dataset.camp === "fasr" ? 2500 : 1500, MOVE = 1800; // at Flaming Arrow, hold until the arrow has flown across
  if (location.hash || matchMedia("(prefers-reduced-motion: reduce)").matches || !Element.prototype.animate) return;
  const camp = document.body.dataset.camp;

  const intro = document.createElement("div");
  intro.className = "intro";
  intro.setAttribute("aria-hidden", "true");
  const sky = document.createElement("div");
  sky.className = "intro-sky";
  const logo = document.createElement("img");
  logo.className = "intro-logo";
  logo.src = camp === "fasr" ? "/assets/logo.png" : "/assets/camps/" + camp + ".png";
  logo.alt = "";
  intro.append(sky, logo);
  document.body.prepend(intro);
  document.documentElement.classList.add("intro-on");

  // Extra movement: cranes at Sand Hill, gulls at Soule, falling leaves at Brorein.
  const BIRD = "M0 14 C10 2 22 2 30 14 C38 2 50 2 60 14 C48 10 40 12 34 20 L30 24 L26 20 C20 12 12 10 0 14 Z";
  const LEAF = "M2 15 C16 -3 40 -1 52 13 L60 15 L52 17 C40 31 16 33 2 15 Z";
  const BITS = {
    shsr: { count: 3, path: BIRD, size: [90, 70, 56], colors: ["#1c0d08"] },
    cs: { count: 4, path: BIRD, size: [46, 36, 52, 30], colors: ["#10233a", "#ffffff"] },
    cojb: { count: 16, path: LEAF, size: [44, 32, 56, 38], colors: ["#fdb813", "#e86d1f", "#9fa374"] },
  };
  // Home page: the sun rises and the bridge cables draw in, like the council patch.
  if (camp === "council") {
    const NS = "http://www.w3.org/2000/svg";
    const node = (name, attrs) => {
      const e = document.createElementNS(NS, name);
      for (const key in attrs) e.setAttribute(key, attrs[key]);
      return e;
    };
    const bridge = node("svg", { class: "intro-bridge", viewBox: "0 0 400 160", preserveAspectRatio: "xMidYMax meet" });
    const sun = node("circle", { cx: 200, cy: 125, r: 62, fill: "#ffd23f", opacity: 0.85 });
    bridge.append(sun);
    sun.animate([{ transform: "translateY(75px)" }, { transform: "none" }], { duration: 1800, easing: "ease-out", fill: "both" });
    const draw = (d, color, width, delay) => {
      const line = node("path", { d, stroke: color, "stroke-width": width, fill: "none", pathLength: 1, "stroke-dasharray": 1 });
      bridge.append(line);
      line.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 700, delay, fill: "both" });
    };
    [20, 70, 330, 380].forEach((x) => draw(`M${x} 160 V122`, "#fff", 5, 0));
    draw("M-200 120 H600", "#1b1b1b", 5, 100);
    [120, 280].forEach((x) => {
      draw(`M${x} 160 V22`, "#fff", 6, 300);
      for (let i = 1; i <= 7; i++) [-1, 1].forEach((side) => draw(`M${x} ${22 + i * 5} L${x + side * i * 11} 118`, "#fff", 1.2, 600 + i * 70));
    });
    intro.insertBefore(bridge, logo);
  }

  const bits = BITS[camp];
  for (let i = 0; bits && i < bits.count; i++) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg"), shape = document.createElementNS(NS, "path");
    const size = bits.size[i % bits.size.length];
    svg.setAttribute("viewBox", "0 0 60 30");
    svg.setAttribute("width", size);
    svg.setAttribute("height", size / 2);
    svg.setAttribute("class", "intro-bit");
    shape.setAttribute("d", bits.path);
    shape.setAttribute("fill", bits.colors[i % bits.colors.length]);
    svg.append(shape);
    intro.append(svg);
    const w = innerWidth, h = innerHeight;
    if (camp === "cojb") {
      const x = ((i * 61) % 100) / 100 * w;
      svg.animate(
        [{ transform: `translate(${x}px,-40px) rotate(0deg)` }, { transform: `translate(${x + (i % 2 ? 60 : -60)}px,${h}px) rotate(${i % 2 ? 320 : -320}deg)` }],
        { duration: 2600 + (i % 5) * 300, delay: (i % 8) * 120, fill: "both" }
      );
    } else {
      const y = h * (0.08 + 0.07 * i);
      svg.animate(
        [{ transform: `translate(${-120 - i * 50}px,${y + 40}px)` }, { transform: `translate(${w + 60}px,${y - 40}px)` }],
        { duration: 2800 + i * 200, delay: i * 150, fill: "both" }
      );
      shape.animate([{ transform: "scaleY(1)" }, { transform: "scaleY(.35)" }], { duration: 260 + i * 40, iterations: Infinity, direction: "alternate" });
    }
  }

  // Flaming Arrow: a burning arrow arcs across the sky while the logo holds.
  if (camp === "fasr") {
    const NS = "http://www.w3.org/2000/svg";
    const node = (name, attrs) => {
      const e = document.createElementNS(NS, name);
      for (const key in attrs) e.setAttribute(key, attrs[key]);
      return e;
    };
    const arrow = node("svg", { viewBox: "0 0 220 60", width: 220, height: 60, class: "intro-bit intro-arrow" });
    const flame = node("g", {});
    flame.append(
      node("path", { d: "M150 30 C160 8 190 14 214 30 C190 46 160 52 150 30 Z", fill: "#e8501a" }),
      node("path", { d: "M152 30 C162 14 184 18 204 30 C184 42 162 46 152 30 Z", fill: "#fb9a1c" }),
      node("path", { d: "M154 30 C164 21 178 23 190 30 C178 37 164 39 154 30 Z", fill: "#ffe27a" })
    );
    arrow.append(
      node("path", { d: "M14 30 H150", stroke: "#8a5a2b", "stroke-width": 4, "stroke-linecap": "round" }),
      node("path", { d: "M14 30 L2 18 M20 30 L8 18 M14 30 L2 42 M20 30 L8 42", stroke: "#f4efe2", "stroke-width": 4, "stroke-linecap": "round" }),
      node("path", { d: "M138 24 L158 30 L138 36 Z", fill: "#3b3b3b" }),
      flame
    );
    intro.insertBefore(arrow, logo);
    const w = innerWidth, h = innerHeight, y0 = h * 0.62, y1 = h * 0.16, y2 = h * 0.5;
    arrow.animate(
      [
        { transform: `translate(-260px,${y0}px) rotate(-24deg)`, offset: 0 },
        { transform: `translate(${w * 0.5 - 110}px,${y1}px) rotate(0deg)`, offset: 0.5 },
        { transform: `translate(${w + 60}px,${y2}px) rotate(26deg)`, offset: 1 },
      ],
      { duration: 1900, delay: 450, easing: "ease-in-out", fill: "both" }
    );
    flame.animate([{ transform: "scale(1,1)" }, { transform: "scale(1.15,.8)" }], { duration: 120, iterations: Infinity, direction: "alternate" });
    flame.style.transformOrigin = "150px 30px";
    // Sparks falling off the tip.
    for (let i = 0; i < 10; i++) {
      const spark = document.createElement("span");
      spark.className = "intro-spark";
      intro.insertBefore(spark, logo);
      const t = i / 10, x = -200 + (w + 300) * t, y = y0 + (y1 - y0) * Math.sin(Math.PI * t * 0.5) * 1.0 + (t > 0.5 ? (y2 - y1) * (t - 0.5) * 2 * 0.4 : 0);
      spark.animate(
        [{ opacity: 0, transform: `translate(${x}px,${y}px)` }, { opacity: 1, offset: 0.2 }, { opacity: 0, transform: `translate(${x - 20}px,${y + 70}px)` }],
        { duration: 700, delay: 450 + t * 1700, fill: "both" }
      );
    }
  }

  let done = false, announce;
  window.introDone = new Promise((resolve) => { announce = resolve; }); // the weather waits for this
  function finish() {
    if (done) return;
    done = true;
    document.documentElement.classList.remove("intro-on");
    intro.remove();
    removeEventListener("keydown", finish);
    removeEventListener("wheel", finish);
    announce();
  }
  // Skip on the click itself, not on pointerdown: the overlay is still there when the click lands,
  // so the tap skips the animation and does nothing to the page underneath.
  intro.addEventListener("click", (event) => { event.preventDefault(); finish(); });
  addEventListener("keydown", finish);
  addEventListener("wheel", finish, { passive: true });
  setTimeout(finish, 8000); // never leave the page covered

  function move() {
    const target = document.querySelector(".hero .logo");
    if (done || !target || scrollY > 0) return finish();
    const from = logo.getBoundingClientRect(), to = target.getBoundingClientRect();
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const timing = { duration: MOVE, easing: "cubic-bezier(.65,0,.25,1)", fill: "forwards" };
    intro.querySelectorAll(".intro-sky, .intro-fire, .intro-bit, .intro-bridge, .intro-spark").forEach((e) => e.animate([{ opacity: 1 }, { opacity: 0 }], timing));
    logo.animate([{ transform: "none" }, { transform: `translate(${dx}px,${dy}px) scale(${to.width / from.width})` }], timing).onfinish = finish;
  }

  document.addEventListener("DOMContentLoaded", () => {
    const flames = document.querySelector(".hero .flames");
    if (done || !flames) return finish();
    const fire = flames.cloneNode(true);
    fire.setAttribute("class", "intro-fire");
    intro.insertBefore(fire, logo);
    (logo.decode ? logo.decode() : Promise.resolve()).catch(() => {}).then(() => setTimeout(move, HOLD));
  });
})();
