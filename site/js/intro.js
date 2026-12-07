"use strict";
// Opening animation: the logo starts centered with the page's artwork (flames, marsh, waves, oaks or bridge),
// then glides to its place in the header. Plays on every page load, except links straight to a section such as #emergency. A tap, click or key press skips it (the click does not reach the page behind). Off for visitors who ask for reduced motion.
(function () {
  const HOLD = document.body.dataset.camp === "fasr" ? 4900 : (document.body.dataset.camp === "cojb" ? 4300 : document.body.dataset.camp === "shsr" ? 6600 : document.body.dataset.camp === "cs" ? 3800 : 1500), MOVE = 1800; // at Flaming Arrow, hold until the arrow has landed and the flame has burst
  if (location.hash || matchMedia("(prefers-reduced-motion: reduce)").matches || !Element.prototype.animate) return;
  const camp = document.body.dataset.camp;
  // Is it raining at camp? (Read when the arrow lands; the forecast has long since loaded by then.)
  let raining = false; // "rain" or "storm" once known
  const watchRain = () => {
  if (window.campWeather) window.campWeather.then((d) => { raining = d.state === "ok" && (d.current.kind === "rain" || d.current.kind === "storm") ? d.current.kind : false; }).catch(() => {});
  };


  // Camps whose patch has birds in it: the logo starts without them and they fly in and settle into place, wings flapping (see patchBirds).
  // Each bird is cut from the logo in pieces (wings flap about the body), positioned in the logo's own pixel space.
  const GULL = (n, l, r, piv) => ({ parts: [{ f: "cs-gull" + n + "l.png", dir: 1, piv, amp: 34, ...l }, { f: "cs-gull" + n + "r.png", dir: -1, piv, amp: 34, ...r }] });
  const PARTS = (list) => ({ parts: list });
  const BIRDS = {
    cs: { w: 601, h: 640, from: [1, 0.1], birds: [
      GULL(1, { x: 74, y: 328, w: 34, h: 40 }, { x: 108, y: 328, w: 34, h: 40 }, [108, 344]),
      GULL(2, { x: 135, y: 331, w: 28, h: 31 }, { x: 163, y: 331, w: 28, h: 31 }, [163, 345]),
    ] },
    // Sand Hill: three cranes against the sunset, each a body piece plus wing piece(s) that beat about the shoulder.
    shsr: { w: 640, h: 588, from: [-1, -0.05], flock: true, birds: [
      PARTS([{ f: "shsr-b1body.png", x: 144, y: 145, w: 197, h: 97, dir: 0 }, { f: "shsr-b1w0.png", x: 167, y: 125, w: 100, h: 84, dir: 0, sy: 0.3, ax: -3.9, piv: [220, 185], root: true }]),
      PARTS([{ f: "shsr-b2full.png", x: 342, y: 204, w: 169, h: 66, dir: 0, sy: 0.16, piv: [425, 224] }]), // one piece: its wings beat below the body, so it flaps by stretching rather than being cut
      PARTS([{ f: "shsr-b3body.png", x: 210, y: 326, w: 302, h: 124, dir: 0 }, { f: "shsr-b3w0.png", x: 198, y: 237, w: 157, h: 193, dir: 0, sy: 0.3, ax: -36.9, piv: [309, 373], root: true }, { f: "shsr-b3w1.png", x: 334, y: 289, w: 88, h: 100, dir: 0, sy: 0.3, ax: 11.9, piv: [365, 354], root: true }]),
    ] },
  };

  const intro = document.createElement("div");
  intro.className = "intro";
  intro.setAttribute("aria-hidden", "true");
  const sky = document.createElement("div");
  sky.className = "intro-sky";
  const logo = document.createElement("img");
  logo.className = "intro-logo";
  // At Flaming Arrow the intro starts with a logo that has no arrow and no flames: the shot arrow sets them alight (see patchArrow).
  const fullLogo = new Image();
  if (camp === "fasr") { fullLogo.src = "/assets/logo.png"; new Image().src = "/assets/arrow.png"; }
  if (camp === "cojb") fullLogo.src = "/assets/camps/cojb.png";
  // Everything the opening animation draws is fetched and decoded first (but never for more than a couple of seconds), so no piece pops in late.
  const loadImg = (url) => new Promise((ok) => { const i = new Image(); i.onload = i.onerror = () => ok(); i.src = url; if (i.decode) i.decode().then(ok, ok); });
  let assetsReady = Promise.resolve();
  if (BIRDS[camp]) {
    fullLogo.src = "/assets/camps/" + camp + ".png";
    assetsReady = Promise.all([loadImg(fullLogo.src), ...BIRDS[camp].birds.flatMap((b) => b.parts.map((p) => loadImg("/assets/camps/" + p.f)))]);
  }
  if (camp === "cojb") assetsReady = loadImg("/assets/camps/cojb.png");
  assetsReady = Promise.race([assetsReady, new Promise((r) => setTimeout(r, 2500))]);
  logo.src = camp === "fasr" ? "/assets/logo-bare.png" : camp === "cojb" ? "/assets/camps/cojb-bare.png" : BIRDS[camp] ? "/assets/camps/" + camp + "-bare.png" : "/assets/camps/" + camp + ".png";
  logo.alt = "";
  intro.append(sky, logo);
  document.body.prepend(intro);
  document.documentElement.classList.add("intro-on");

  // Extra movement: cranes at Sand Hill, gulls at Soule, falling leaves at Brorein.
  const BIRD = "M0 14 C10 2 22 2 30 14 C38 2 50 2 60 14 C48 10 40 12 34 20 L30 24 L26 20 C20 12 12 10 0 14 Z";
  const LEAF = "M2 15 C16 -3 40 -1 52 13 L60 15 L52 17 C40 31 16 33 2 15 Z";
  const BITS = {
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


  // Brorein: a sunset instead of falling leaves. The sky slides from day to gold to orange to dusk green while the sun sinks behind the patch,
  // and fireflies come out as it darkens.
  function sunset() {
    if (camp !== "cojb" || !intro.animate) return;
    sky.classList.add("intro-sunset");
    logo.style.filter = "none"; // its gold glow would shine into the see-through sky and tint the orange; the finished patch brings the glow with it
    const dur = 3600;
    sky.animate([{ backgroundPosition: "50% 0%" }, { backgroundPosition: "50% 100%" }], { duration: dur, easing: "cubic-bezier(.45,.1,.6,1)", fill: "both" });
    const sun = document.createElement("div");
    sun.className = "intro-sun";
    intro.insertBefore(sun, logo);
    sun.animate([{ top: "6%", opacity: 1, transform: "translateX(-50%) scale(.9)" }, { top: "58%", opacity: 1, transform: "translateX(-50%) scale(1.25)", offset: .75 }, { top: "74%", opacity: 0, transform: "translateX(-50%) scale(1.3)" }], { duration: dur, easing: "ease-in", fill: "both" });
    // The patch's gold and orange sky is see-through in the opening logo, so the sunset shows through it. When the sky has settled on those same
    // colours the finished patch fades in over it (same pixels) and the intro carries on.
    const rect = logo.getBoundingClientRect(), W = logo.offsetWidth, H = logo.offsetHeight;
    const done_ = document.createElement("img");
    done_.src = "/assets/camps/cojb.png";
    done_.alt = "";
    done_.className = "intro-bit";
    done_.style.cssText = "left:" + (rect.left + rect.width / 2 - W / 2) + "px;top:" + (rect.top + rect.height / 2 - H / 2) + "px;width:" + W + "px;height:" + H + "px;opacity:0;filter:drop-shadow(0 0 26px rgba(252,184,28,.6))";
    intro.insertBefore(done_, logo.nextSibling);
    // Exactly the patch's own sky colours (gold above orange), shaped like the patch, fade in behind the see-through parts first, so the
    // handover to the finished logo has no colour jump.
    // The sky itself settles on the patch's exact colours at the patch's own heights: gold down to where the tree starts (49% of the patch),
    // orange from where it ends (56%). The blend between them is hidden behind the tree, and reads as the horizon either side of the patch.
    const top0 = rect.top + rect.height / 2 - H / 2, goldEnd = top0 + H * 0.49, orgStart = top0 + H * 0.535, vh = innerHeight;
    const endSky = document.createElement("div");
    endSky.className = "intro-endsky";
    endSky.style.background = "linear-gradient(180deg,#ffd25a 0," + "#fcb712 " + Math.max(0, top0 + H * 0.3) / vh * 100 + "%,#fcb712 " + goldEnd / vh * 100 + "%,#e86c1e " + orgStart / vh * 100 + "%,#e86c1e 100%)";
    intro.insertBefore(endSky, logo); // in front of the sinking sun, so it sets behind the horizon
    endSky.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1500, delay: dur - 1700, easing: "ease-in-out", fill: "both" });
    const fade = done_.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: dur - 200, easing: "ease-in-out", fill: "both" });
    fade.finished.then(() => { if (!done) { logo.src = fullLogo.src; logo.style.filter = ""; done_.remove(); } }).catch(() => {});
  }

  // The patch's own birds fly in from the side with flapping wings, slow to a glide, and settle exactly where the logo has them.
  function patchBirds() {
    const cfg = BIRDS[camp], NS = "http://www.w3.org/2000/svg";
    const rect = logo.getBoundingClientRect(), W = logo.offsetWidth, H = logo.offsetHeight;
    if (!cfg || !W || !H) return;
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 " + cfg.w + " " + cfg.h);
    svg.setAttribute("width", W);
    svg.setAttribute("height", H);
    svg.setAttribute("class", "intro-bit intro-patch");
    svg.style.cssText = "left:" + (rect.left + rect.width / 2 - W / 2) + "px;top:" + (rect.top + rect.height / 2 - H / 2) + "px;overflow:visible";
    intro.insertBefore(svg, logo.nextSibling);
    const last = [];
    cfg.birds.forEach((bird, bi) => {
      const g = document.createElementNS(NS, "g");
      g.style.transformBox = "view-box";
      svg.append(g);
      // A flock arrives as one, near its final formation, same speed and start; the gulls keep their staggered arrivals.
      const k = cfg.flock ? 0 : bi;
      const dur = (cfg.flock ? 5200 : 2300) + k * 350, delay = 250 + k * 300;
      const sx = cfg.from[0] * (cfg.w + (cfg.flock ? 150 : 400) + k * 160) + (cfg.flock ? cfg.from[0] * bi * 25 : 0), sy = cfg.from[1] * cfg.h - k * 40;
      const fly = g.animate([{ transform: "translate(" + sx + "px," + sy + "px)" }, { transform: "translate(0,0)" }], { duration: dur, delay, easing: cfg.flock ? "cubic-bezier(.3,.35,.45,1)" : "cubic-bezier(.2,.6,.3,1)", fill: "both" });
      last.push(fly);
      bird.parts.forEach((part) => {
        if (part.root) {
          // A still sliver of the wing where it joins the body, underneath, so the join never shows sky.
          const under = document.createElementNS(NS, "image");
          under.setAttribute("href", "/assets/camps/" + part.f.replace(".png", "-root.png"));
          under.setAttribute("x", part.x); under.setAttribute("y", part.y); under.setAttribute("width", part.w); under.setAttribute("height", part.h);
          g.append(under);
        }
        const img = document.createElementNS(NS, "image");
        img.setAttribute("href", "/assets/camps/" + part.f);
        img.setAttribute("x", part.x); img.setAttribute("y", part.y); img.setAttribute("width", part.w); img.setAttribute("height", part.h);
        img.style.transformBox = "view-box";
        if (part.piv) img.style.transformOrigin = part.piv[0] + "px " + part.piv[1] + "px";
        g.append(img);
        if (!part.dir && !part.sy) return;
        // Flap, with the wings beating less and less as it glides in, so it lands in exactly the pose the logo has.
        const N = 48, beats = (cfg.flock ? 5 : 6) + bi, frames = [];
        for (let i = 0; i <= N; i++) {
          const t = i / N, env = Math.pow(1 - t, 1.4), beat = Math.sin(t * beats * 2 * Math.PI);
          frames.push({ transform: part.sy ? (part.ax ? "rotate(" + part.ax + "deg) scale(1," + (1 + part.sy * env * beat).toFixed(3) + ") rotate(" + -part.ax + "deg)" : "scale(1," + (1 + part.sy * env * beat).toFixed(3) + ")") : "rotate(" + (part.dir * part.amp * env * beat).toFixed(2) + "deg)", offset: t });
        }
        img.animate(frames, { duration: dur, delay, easing: "linear", fill: "both" });
      });
    });
    // Once they have all landed the real logo takes over (same pixels) and the overlay goes.
    Promise.all(last.map((a) => a.finished)).then(() => {
      if (done) return;
      logo.src = fullLogo.src;
      setTimeout(() => svg.remove(), 120);
    }).catch(() => {});
  }

  // Flaming Arrow: the arrow from the patch is shot in from the lower right over the "o" and bursts into its flame.
  // Everything is drawn in the logo's own pixel space (640 x 671) on an overlay that sits exactly over the logo, so it lines up at any size.
  function patchArrow() {
    const NS = "http://www.w3.org/2000/svg";
    const node = (name, attrs, ...kids) => {
      const e = document.createElementNS(NS, name);
      for (const key in attrs) e.setAttribute(key, attrs[key]);
      e.append(...kids);
      return e;
    };
    const rect = logo.getBoundingClientRect(), W = logo.offsetWidth, H = logo.offsetHeight;
    if (!W || !H) return;
    const svg = node("svg", { viewBox: "0 0 640 671", width: W, height: H, class: "intro-bit intro-patch" });
    svg.style.cssText = "left:" + (rect.left + rect.width / 2 - W / 2) + "px;top:" + (rect.top + rect.height / 2 - H / 2) + "px;overflow:visible";
    const TIP = [385, 372], ANGLE = 22.6, ux = Math.cos((ANGLE * Math.PI) / 180), uy = Math.sin((ANGLE * Math.PI) / 180);
    // The burst: the flame that stands where the "o" is.
    const flame = node("g", { opacity: 0 });
    flame.append(
      node("path", { d: "M338 402 C326 340 366 334 362 272 C360 236 378 214 392 186 C402 228 432 250 442 292 C454 338 432 382 424 408 C408 436 356 436 338 402 Z", fill: "#e8501a" }),
      node("path", { d: "M352 400 C346 352 376 344 376 298 C376 270 388 252 396 232 C404 262 424 280 430 312 C438 350 422 384 414 404 C402 424 362 424 352 400 Z", fill: "#fb9a1c" }),
      node("path", { d: "M362 398 C360 366 384 358 388 330 C396 346 412 358 412 380 C412 402 402 414 388 414 C374 414 364 410 362 398 Z", fill: "#ffd23f" }),
      node("circle", { cx: 386, cy: 392, r: 14, fill: "#fff6c8" })
    );
    flame.style.transformBox = "fill-box";
    flame.style.transformOrigin = "50% 100%";
    const glow = node("circle", { cx: TIP[0], cy: TIP[1], r: 30, fill: "rgba(255,200,80,.9)", opacity: 0 });
    // The arrow, pointing up and to the left, drawn along +x from its tip at (0,0).
    const arrow = node("g", {});
    // The arrow itself is cut from the logo (assets/arrow.png: shaft, fletching, nock and the die-cut outline), so it is the very same artwork.
    arrow.append(node("image", { href: "/assets/arrow.png", x: 1, y: -3, width: 256, height: 132 }));
    // It flies in burning: a flame wrapped behind the head, streaming back along the shaft and flickering.
    const torch = node("g", { transform: "translate(" + (ux * 22).toFixed(1) + " " + (uy * 22).toFixed(1) + ") rotate(" + ANGLE + ")" });
    const lick = node("g", {});
    lick.append(
      node("path", { d: "M-8 0 C-6 -12 10 -15 26 -11 C40 -8 52 -4 64 0 C52 4 40 8 26 11 C10 15 -6 12 -8 0 Z", fill: "#e8501a", opacity: 0.92 }),
      node("path", { d: "M-5 0 C-3 -8 9 -10 22 -7 C32 -5 40 -2 48 0 C40 2 32 5 22 7 C9 10 -3 8 -5 0 Z", fill: "#fb9a1c" }),
      node("path", { d: "M-2 0 C0 -5 8 -6 16 -4 C22 -3 27 -1 31 0 C27 1 22 3 16 4 C8 6 0 5 -2 0 Z", fill: "#ffd23f" }),
      node("circle", { cx: 3, cy: 0, r: 3.4, fill: "#fff6c8" })
    );
    lick.style.transformBox = "fill-box";
    lick.style.transformOrigin = "0% 50%";
    torch.append(lick);
    const holder = node("g", { transform: "translate(" + TIP[0] + " " + TIP[1] + ")" }, arrow, torch); // the arrow is already drawn at its own angle
    // The flight is animated on an outer group so it moves along the screen line, not along the arrow's rotated axes.
    const mover = node("g", { opacity: 0 }, holder);
    // The full logo (its flames and its arrow) sits invisible under the effects and fades in as the arrow lands.
    const full = node("image", { href: fullLogo.src, x: 0, y: 0, width: 640, height: 671, opacity: 0 });
    // The target: the "o" starts as an archery target, which the arrow hits before anything catches fire.
    const [ox, oy] = [385, 371];
    const target = node("g", {});
    [[40, "#f4f1e8", "#2a2a2a"], [32, "#1d1d1d", null], [24, "#2f86c8", null], [16, "#d8322a", null], [8, "#ffd23f", null]].forEach(([r, fill, stroke]) =>
      target.append(node("circle", Object.assign({ cx: ox, cy: oy, r, fill }, stroke ? { stroke, "stroke-width": 2.5 } : {}))));
    [36, 28, 20, 12].forEach((r) => target.append(node("circle", { cx: ox, cy: oy, r, fill: "none", stroke: "rgba(255,255,255,.35)", "stroke-width": 0.8 })));
    const char = node("circle", { cx: ox, cy: oy, r: 41, fill: "#2a160c", opacity: 0 });
    target.append(char);
    target.style.transformOrigin = ox + "px " + oy + "px";
    // The arrow quivers about its tip when it lands.
    const quiver = node("g", {}, mover);
    quiver.style.transformOrigin = TIP[0] + "px " + TIP[1] + "px";
    svg.append(full, target, glow, flame, quiver);
    intro.insertBefore(svg, logo.nextSibling);
    // Fly in: start far down the arrow's own line, swing slightly, and arrive tip-first.
    const FLY = 1500, D = 1100, sx = ux * D, sy = uy * D, bow = 0; // straight along its own line
    const at = (f, lift) => "translate(" + sx * f + "px," + (sy * f - lift) + "px)"; // f: 1 at the start, 0 at the tip
    const fly = mover.animate(
      [
        { transform: at(1, bow * 0.2), opacity: 0 },
        { transform: at(0.8, bow * 0.5), opacity: 1, offset: 0.12 },
        { transform: at(0.35, bow * 0.45), opacity: 1, offset: 0.62 },
        { transform: at(0, 0), opacity: 1 },
      ],
      { duration: FLY, delay: 350, easing: "cubic-bezier(.4,0,.8,.7)", fill: "both" }
    );
    lick.animate([{ transform: "scale(1,1)" }, { transform: "scale(1.18,.86)" }, { transform: "scale(.9,1.12)" }, { transform: "scale(1.1,.94)" }, { transform: "scale(1,1)" }], { duration: 260, iterations: Infinity });
    // Thunk: the arrow lands in the bullseye; the target jolts back along the arrow's line and the arrow quivers.
    const hit = 350 + FLY;
    target.animate([{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "scale(1.06)", offset: 0.7 }, { opacity: 1, transform: "scale(1)" }], { duration: 420, delay: 60, easing: "ease-out", fill: "backwards" });
    target.animate([{ transform: "translate(0,0)" }, { transform: "translate(" + -ux * 7 + "px," + -uy * 7 + "px) rotate(-2deg)", offset: 0.18 }, { transform: "translate(" + ux * 2 + "px," + uy * 2 + "px) rotate(1deg)", offset: 0.45 }, { transform: "translate(0,0)" }], { duration: 380, delay: hit, easing: "ease-out" });
    quiver.animate([0, 4, -3.2, 2.4, -1.6, 1, -0.5, 0].map((deg, i, all) => ({ transform: "rotate(" + deg + "deg)", offset: i / (all.length - 1) })), { duration: 520, delay: hit, easing: "linear" });
    // A beat later it catches: the glow flashes, the target chars and burns away, the flame leaps up from the tip and settles,
    // then it all gives way to the logo's own.
    const lit = hit + 300; // the arrow is already burning, so the target catches almost at once
    // At the thunk the arrow's own flame flares up, then gives way to the burst.
    lick.animate([{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], { duration: 700, delay: lit, fill: "forwards" });
    torch.animate([{ transform: "translate(" + (ux * 22).toFixed(1) + "px," + (uy * 22).toFixed(1) + "px) rotate(" + ANGLE + "deg) scale(1)" }, { transform: "translate(" + (ux * 22).toFixed(1) + "px," + (uy * 22).toFixed(1) + "px) rotate(" + ANGLE + "deg) scale(1.6)" }], { duration: 300, delay: hit, easing: "ease-out", fill: "forwards" });
    char.animate([{ opacity: 0 }, { opacity: 0.75 }], { duration: 500, delay: lit - 100, easing: "ease-in", fill: "both" });
    target.animate([{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(.88)" }], { duration: 650, delay: lit + 250, easing: "ease-in", fill: "forwards" });
    // Embers drop off the burning arrow as it flies, arc down and land along the bottom; the fire there catches where each one lands
    // and spreads outward from those spots until the whole line is burning.
    const fire = intro.querySelector(".intro-fire");
    const zones = []; // [x within the fire strip, time it caught]
    let firstCatch = null;
    function catchAt(xScreen) {
      if (!fire) return;
      const fr = fire.getBoundingClientRect();
      zones.push([xScreen - fr.left, performance.now()]);
      if (firstCatch === null) {
        firstCatch = performance.now();
        const ignite = [{ opacity: 0.2, transform: "scaleY(.3)", filter: "brightness(.5) saturate(.8)" }, { opacity: 1, transform: "scaleY(.7)", filter: "brightness(.85) saturate(1)", offset: 0.35 }, { opacity: 1, transform: "scaleY(1)", filter: "brightness(1) saturate(1)" }];
        fire.animate(ignite, { duration: 2400, easing: "ease-in-out", fill: "both" });
        requestAnimationFrame(spread);
      }
    }
    function spread() {
      if (!fire || !fire.isConnected) return;
      const fr = fire.getBoundingClientRect(), t = performance.now();
      let covered = true;
      const masks = zones.map(([x, t0]) => {
        const rx = 18 + ((t - t0) / 1000) * 480, ry = Math.min(fr.height * 2.2, 30 + rx * 1.5);
        if (rx < fr.width * 1.1) covered = false;
        return "radial-gradient(" + rx.toFixed(0) + "px " + ry.toFixed(0) + "px at " + x.toFixed(0) + "px 100%,#000 65%,transparent 100%)";
      });
      if (covered && zones.length) { fire.style.webkitMaskImage = fire.style.maskImage = ""; return; }
      fire.style.webkitMaskImage = fire.style.maskImage = masks.join(",");
      requestAnimationFrame(spread);
    }
    if (fire) fire.style.webkitMaskImage = fire.style.maskImage = "linear-gradient(transparent,transparent)"; // dark until the first ember lands
    const ground = () => (fire ? fire.getBoundingClientRect().bottom - fire.getBoundingClientRect().height * 0.12 : innerHeight - 20);
    function ember(k) {
      if (done) return;
      const r = lick.getBoundingClientRect(), x = r.left + r.width * 0.55, y = r.top + r.height / 2, gy = ground();
      if (!r.width || x < -10 || x > innerWidth + 10 || y > gy - 30) return; // only from where the arrow is on screen
      // It keeps a little of the arrow's speed (up and to the left), then falls.
      const g = 2200, vx = -ux * (70 + (k % 3) * 25), vy = -uy * (60 + (k % 2) * 30), d = gy - y;
      const T = (-vy + Math.sqrt(vy * vy + 2 * g * d)) / g;
      const dot = document.createElement("i");
      dot.className = "intro-bit intro-ember";
      dot.style.left = x + "px";
      dot.style.top = y + "px";
      intro.insertBefore(dot, logo);
      const frames = [];
      for (let i = 0; i <= 8; i++) {
        const t = (T * i) / 8;
        frames.push({ transform: "translate(" + (vx * t).toFixed(1) + "px," + (vy * t + 0.5 * g * t * t).toFixed(1) + "px) scale(" + (1 - i * 0.04).toFixed(2) + ")", opacity: i % 2 ? 0.75 : 1 });
      }
      dot.animate(frames, { duration: T * 1000, easing: "linear", fill: "forwards" }).onfinish = () => {
        const lx = x + vx * T;
        dot.remove();
        // A little flare where it lands, then the fire catches there.
        for (let j = 0; j < 4; j++) {
          const p = document.createElement("i");
          p.className = "intro-bit intro-ember small";
          p.style.left = lx + "px";
          p.style.top = gy + "px";
          intro.insertBefore(p, logo);
          p.animate([{ transform: "translate(0,0)", opacity: 1 }, { transform: "translate(" + (j - 1.5) * 9 + "px," + (-14 - (j % 2) * 10) + "px)", opacity: 0 }], { duration: 450, easing: "ease-out", fill: "forwards" }).onfinish = () => p.remove();
        }
        catchAt(lx);
      };
    }
    for (let k = 0; k < 10; k++) setTimeout(() => ember(k), 350 + FLY * (0.12 + k * 0.07) + (k % 3) * 25);
    // If no ember made it down (a very short window), the fire catches from below the target when the arrow lands.
    setTimeout(() => { if (firstCatch === null && !done) catchAt(svg.getBoundingClientRect().left + (TIP[0] / 640) * svg.getBoundingClientRect().width); }, lit);
    if (fire && raining) {
      // Rain at camp: once it's alight the fire only starts to sputter here, with the first wisps of smoke.
      // It dies down on the page afterwards (see weather.js), so it isn't out before anyone sees it burn.
      window.introSputter = true;
      fire.style.transformOrigin = "50% 100%";
      fire.animate([{ transform: "scaleY(1)", filter: "brightness(1)" }, { transform: "scaleY(.9)", filter: "brightness(.88)", offset: 0.45 }, { transform: "scaleY(.96)", filter: "brightness(.95)", offset: 0.6 }, { transform: "scaleY(.9)", filter: "brightness(.88)" }], { duration: 1600, delay: lit + 2400, easing: "ease-in-out", fill: "forwards", composite: "replace" });
      const smoke = wx.smoke();
      smoke.classList.add("intro-bit");
      smoke.style.cssText += ";top:auto;left:0;right:0;bottom:0;height:34vh;opacity:0";
      intro.insertBefore(smoke, logo);
      smoke.animate([{ opacity: 0 }, { opacity: 0.15 }], { duration: 1600, delay: lit + 2400, easing: "ease-in", fill: "forwards" });
    }
    // The arrow lights the flame first; once that is burning, the full logo (the rest of the flames, and the logo's own arrow) fades in over the bare one, same size and position, and replaces it for the glide.
    full.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1100, delay: lit + 900, easing: "ease-in-out", fill: "both" }).finished.then(() => { if (!done) logo.src = fullLogo.src; }).catch(() => {});
    glow.animate([{ opacity: 0, transform: "scale(.3)" }, { opacity: 1, transform: "scale(1.6)", offset: 0.25 }, { opacity: 0, transform: "scale(4)" }], { duration: 650, delay: lit - 80, fill: "both" }).onfinish = () => glow.remove();
    glow.style.transformBox = "fill-box";
    glow.style.transformOrigin = "50% 50%";
    flame.animate(
      [
        { opacity: 0, transform: "scale(.2,.05)" },
        { opacity: 1, transform: "scale(1.15,1.3)", offset: 0.2 },
        { opacity: 1, transform: "scale(1,1)", offset: 0.34 },
        { opacity: 1, transform: "scale(1.05,1.12)", offset: 0.6 },
        { opacity: 0, transform: "scale(1.02,1.04)" },
      ],
      { duration: 2200, delay: lit - 40, fill: "both", easing: "ease-out" }
    );
    arrow.animate([{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], { duration: 1500, delay: lit, fill: "both" });
    // Sparks thrown off by the impact.
    for (let i = 0; i < 16; i++) {
      const ang = (-170 + i * 22 + (i % 3) * 7) * (Math.PI / 180), far = 50 + (i % 5) * 22;
      const spark = node("circle", { cx: TIP[0], cy: TIP[1], r: 2.4 + (i % 3) * 0.8, fill: i % 2 ? "#ffe27a" : "#ff8a1c", opacity: 0 });
      svg.append(spark);
      spark.animate([{ opacity: 1, transform: "translate(0,0)" }, { opacity: 0, transform: "translate(" + Math.cos(ang) * far + "px," + (Math.sin(ang) * far - 20) + "px)" }], { duration: 700 + (i % 4) * 120, delay: lit, easing: "ease-out", fill: "both" });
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
    // In rain, wait for the fire to die back before the logo leaves.
    const target = document.querySelector(".hero .logo");
    if (done || !target || scrollY > 0) return finish();
    const from = logo.getBoundingClientRect(), to = target.getBoundingClientRect();
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const timing = { duration: MOVE, easing: "cubic-bezier(.65,0,.25,1)", fill: "forwards" };
    intro.querySelectorAll(".intro-sky, .intro-endsky, .intro-sun, .intro-fire, .intro-bit, .intro-bridge, .intro-spark").forEach((e) => e.animate([{ opacity: 1 }, { opacity: 0 }], timing));
    logo.animate([{ transform: "none" }, { transform: `translate(${dx}px,${dy}px) scale(${to.width / from.width})` }], timing).onfinish = finish;
  }

  document.addEventListener("DOMContentLoaded", () => {
    watchRain();
    const flames = document.querySelector(".hero .flames");
    if (done || !flames) return finish();
    const fire = flames.cloneNode(true);
    fire.setAttribute("class", "intro-fire");
    intro.insertBefore(fire, logo);
    // At Flaming Arrow the fire along the bottom starts as low, dark embers and is set alight by the arrow (see patchArrow).
    if (camp === "fasr") { fire.style.transformOrigin = "50% 100%"; fire.style.transform = "scaleY(.3)"; fire.style.opacity = "0"; fire.style.filter = "brightness(.3) saturate(.7)"; }
    (logo.decode ? logo.decode() : Promise.resolve()).catch(() => {}).then(() => assetsReady).then(() => { if (camp === "fasr" && !done) patchArrow(); else if (BIRDS[camp] && !done) patchBirds(); else if (camp === "cojb" && !done) sunset(); setTimeout(move, HOLD); });
  });
})();
