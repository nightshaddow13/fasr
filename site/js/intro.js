"use strict";
// Opening animation: the logo starts centered with the page's artwork (flames, marsh, waves, oaks or bridge),
// then glides to its place in the header. Plays once per camp per browser session. A tap or key press skips it. Off for visitors who ask for reduced motion.
(function () {
  const HOLD = 1500, MOVE = 1800;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !Element.prototype.animate) return;
  const camp = document.body.dataset.camp;
  try {
    if (sessionStorage.getItem("introSeen-" + camp)) return;
    sessionStorage.setItem("introSeen-" + camp, "1");
  } catch (e) { /* storage blocked: just play it */ }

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

  // Today's weather at this camp, if it arrives while the animation is still showing.
  if (window.campWeather) window.campWeather.then((w) => {
    if (w.state !== "ok" || !intro.isConnected) return;
    const layer = wx.scene(w.current);
    const badge = wx.badge(w.current);
    badge.classList.add("intro-wx");
    layer.classList.add("intro-wx");
    intro.insertBefore(layer, logo);
    intro.append(badge);
  });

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

  let done = false;
  function finish() {
    if (done) return;
    done = true;
    document.documentElement.classList.remove("intro-on");
    intro.remove();
    removeEventListener("keydown", finish);
    removeEventListener("wheel", finish);
  }
  intro.addEventListener("pointerdown", finish);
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
    intro.querySelectorAll(".intro-sky, .intro-fire, .intro-bit, .intro-bridge, .intro-wx").forEach((e) => e.animate([{ opacity: 1 }, { opacity: 0 }], timing));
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
