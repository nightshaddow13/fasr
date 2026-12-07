"use strict";
// Shows a banner while the camp lightning alert is active. It never says that it is safe.
(function () {
  const bar = $("lightning");
  // While the alert is active, lightning strikes in the header sky. &lightning=on previews an active alert: the banner (marked
  // "preview") and the strikes. Strikes: none for reduced motion, as it's flashing light.
  const preview = new URLSearchParams(location.search).get("lightning") === "on";
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const NS = "http://www.w3.org/2000/svg";
  let timer = 0;
  function bolt() {
    const hero = document.querySelector("header.hero");
    if (!hero || document.hidden) return;
    const W = hero.clientWidth, H = hero.clientHeight;
    if (!W || !H) return;
    // Anywhere across the sky, from the very top to the ground at the header's foot.
    const ground = H * (0.9 + Math.random() * 0.08);
    const channels = []; // [points, depth, startY]
    // A channel grows downward in short jagged steps around a heading, throwing off forks that spread outward and fork again.
    const grow = (x, y, heading, depth, budget) => {
      const pts = [[x, y]];
      let h = heading;
      for (let n = 0; n < budget && y < ground; n++) {
        h += (Math.random() - 0.5) * 0.9; // jag
        h = h * 0.7 + heading * 0.3; // but keep the overall line
        const step = (depth ? 9 : 13) + Math.random() * (depth ? 12 : 18);
        x += Math.sin(h) * step;
        y += Math.cos(h) * step;
        pts.push([x, Math.min(y, ground)]);
        // Forks: likelier on the main channel, fanning out to either side and downward.
        if (depth < 3 && n > 1 && Math.random() < [0.22, 0.16, 0.1][depth]) {
          const out = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.6);
          grow(x, y, heading + out, depth + 1, Math.round(budget * (0.25 + Math.random() * 0.3)) + 2);
        }
      }
      channels.push([pts, depth, pts[0][1]]);
    };
    const x0 = W * (0.04 + Math.random() * 0.92);
    grow(x0, -6, (Math.random() - 0.5) * 0.5, 0, 400);
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "lx-strike");
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("aria-hidden", "true");
    const line = (p) => "M" + p.map(([a, b]) => a.toFixed(1) + " " + b.toFixed(1)).join(" L");
    const path = (d, w, c, o) => { const e = document.createElementNS(NS, "path"); e.setAttribute("d", d); e.setAttribute("fill", "none"); e.setAttribute("stroke", c); e.setAttribute("stroke-width", w); e.setAttribute("stroke-linejoin", "round"); e.setAttribute("stroke-linecap", "round"); e.setAttribute("opacity", o); return e; };
    const glow = document.createElementNS(NS, "g"), forks = document.createElementNS(NS, "g"), core = document.createElementNS(NS, "g");
    channels.forEach(([pts, depth]) => {
      const d = line(pts), w = [3, 1.6, 1.1, 0.8][depth];
      glow.append(path(d, w * 4, "#9fc8ff", depth ? 0.18 : 0.35));
      (depth ? forks : core).append(path(d, w, depth ? "#e3efff" : "#ffffff", depth ? 0.85 : 1));
    });
    svg.append(glow, forks, core);
    const sky = document.createElement("div");
    sky.className = "lx-sky";
    sky.style.background = "radial-gradient(ellipse at " + (x0 / W * 100).toFixed(0) + "% 15%,#eaf3ff,rgba(234,243,255,.35) 55%,transparent 85%)";
    const scene = hero.querySelector(".wx-scene");
    hero.insertBefore(sky, scene ? scene.nextSibling : hero.firstChild);
    hero.insertBefore(svg, sky.nextSibling);
    // The leader races down from the top (faint), then the return stroke lights the whole channel, the forks die first,
    // and the main channel flickers once more before going out. Two flashes, under a second.
    svg.style.opacity = "1";
    svg.animate([{ clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)" }], { duration: 170, easing: "cubic-bezier(.3,0,.8,1)", fill: "forwards" });
    const t = { duration: 900, easing: "linear" };
    core.animate([{ opacity: 0.55 }, { opacity: 0.6, offset: 0.18 }, { opacity: 1, offset: 0.2 }, { opacity: 0.35, offset: 0.36 }, { opacity: 1, offset: 0.48 }, { opacity: 0.7, offset: 0.68 }, { opacity: 0 }], t);
    glow.animate([{ opacity: 0.3 }, { opacity: 0.3, offset: 0.18 }, { opacity: 1, offset: 0.2 }, { opacity: 0.3, offset: 0.36 }, { opacity: 0.9, offset: 0.48 }, { opacity: 0 }], t);
    forks.animate([{ opacity: 0.5 }, { opacity: 0.55, offset: 0.18 }, { opacity: 1, offset: 0.2 }, { opacity: 0.25, offset: 0.36 }, { opacity: 0.5, offset: 0.48 }, { opacity: 0, offset: 0.62 }, { opacity: 0 }], t).onfinish = () => svg.remove();
    sky.animate([{ opacity: 0 }, { opacity: 0, offset: 0.18 }, { opacity: 0.24, offset: 0.21 }, { opacity: 0.04, offset: 0.36 }, { opacity: 0.16, offset: 0.48 }, { opacity: 0 }], t).onfinish = () => sky.remove();
  }
  function strikes(on) {
    if (calm || !on) { clearTimeout(timer); timer = 0; return; }
    if (timer) return;
    const next = () => { timer = setTimeout(() => { bolt(); next(); }, 2500 + Math.random() * 5000); };
    timer = setTimeout(() => { bolt(); next(); }, 900);
  }
  let endsAt = null, active = false, stale = false;
  function draw() {
    bar.hidden = !active;
    strikes(active || preview);
    if (!active) return;
    const left = endsAt === null ? null : Math.max(0, Math.round((endsAt - Date.now()) / 1000));
    const clock = left ? [Math.floor(left / 3600), Math.floor((left % 3600) / 60), left % 60].map((n) => String(n).padStart(2, "0")).join(":") : "";
    $("lxClock").textContent = clock;
    $("lxText").textContent = (clock ? "Estimated time to all clear" : "Wait for the official all clear") + (stale ? " (cannot refresh right now)" : "");
  }
  async function check() {
    let data;
    if (preview) {
      if (!active) $("lxTitle").textContent = "Lightning alert at camp: seek shelter (preview)";
      active = true;
      endsAt = null;
      return draw();
    }
    try {
      const r = await fetch("/api/lightning?camp=" + document.body.dataset.camp, { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      data = await r.json();
    } catch (e) {
      data = { state: "unknown" };
    }
    stale = data.state === "unknown"; // an alert already showing stays up
    if (data.state === "active") {
      if (!active) $("lxTitle").textContent = "Lightning alert at camp: seek shelter"; // set once so screen readers announce it once
      active = true;
      endsAt = data.secondsLeft ? Date.now() + data.secondsLeft * 1000 : null;
    } else if (data.state === "inactive") active = false;
    draw();
  }
  check();
  setInterval(check, 30000);
  setInterval(draw, 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
})();
