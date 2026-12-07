"use strict";
// Opening animation: the logo starts centered with the page's artwork (flames, marsh, waves, oaks or bridge),
// then glides to its place in the header. Plays on every page load, except links straight to a section such as #emergency. A tap, click or key press skips it (the click does not reach the page behind). Off for visitors who ask for reduced motion.
(function () {
  const HOLD = document.body.dataset.camp === "fasr" ? 4200 : (document.body.dataset.camp === "cojb" ? 4300 : document.body.dataset.camp === "shsr" ? 6600 : document.body.dataset.camp === "cs" ? 3800 : 1500), MOVE = 1800; // at Flaming Arrow, hold until the arrow has landed and the flame has burst
  if (location.hash || matchMedia("(prefers-reduced-motion: reduce)").matches || !Element.prototype.animate) return;
  const camp = document.body.dataset.camp;
  // Is it raining at camp? (Read when the arrow lands; the forecast has long since loaded by then.)
  let raining = false; // "rain" or "storm" once known
  let extended = false;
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
      PARTS([{ f: "shsr-b1body.png", x: 144, y: 145, w: 197, h: 97, dir: 0 }, { f: "shsr-b1w0.png", x: 167, y: 125, w: 100, h: 84, dir: -1, piv: [238, 196], amp: 12 }]),
      PARTS([{ f: "shsr-b2full.png", x: 342, y: 204, w: 169, h: 66, dir: 0, sy: 0.16, piv: [425, 224] }]), // one piece: its wings beat below the body, so it flaps by stretching rather than being cut
      PARTS([{ f: "shsr-b3body.png", x: 210, y: 326, w: 302, h: 124, dir: 0 }, { f: "shsr-b3w0.png", x: 198, y: 237, w: 157, h: 193, dir: -1, piv: [338, 388], amp: 11 }, { f: "shsr-b3w1.png", x: 334, y: 289, w: 88, h: 100, dir: 1, piv: [388, 374], amp: 14 }]),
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
  if (camp === "council") fullLogo.src = "/assets/camps/council.png";
  // Everything the opening animation draws is fetched and decoded first (but never for more than a couple of seconds), so no piece pops in late.
  const loadImg = (url) => new Promise((ok) => { const i = new Image(); i.onload = i.onerror = () => ok(); i.src = url; if (i.decode) i.decode().then(ok, ok); });
  let assetsReady = Promise.resolve();
  if (BIRDS[camp]) {
    fullLogo.src = "/assets/camps/" + camp + ".png";
    assetsReady = Promise.all([loadImg(fullLogo.src), ...BIRDS[camp].birds.flatMap((b) => b.parts.map((p) => loadImg("/assets/camps/" + p.f)))]);
  }
  if (camp === "cojb") assetsReady = loadImg("/assets/camps/cojb.png");
  if (camp === "council") assetsReady = Promise.all(["council", "council-bare", "council-sun", "council-rays", "council-top"].map((n) => loadImg("/assets/camps/" + n + ".png")));
  assetsReady = Promise.race([assetsReady, new Promise((r) => setTimeout(r, 2500))]);
  logo.src = camp === "fasr" ? "/assets/logo-bare.png" : camp === "cojb" ? "/assets/camps/cojb-bare.png" : BIRDS[camp] || camp === "council" ? "/assets/camps/" + camp + "-bare.png" : "/assets/camps/" + camp + ".png";
  logo.alt = "";
  intro.append(sky, logo);
  document.body.prepend(intro);
  document.documentElement.classList.add("intro-on");

  // Extra movement: cranes at Sand Hill, gulls at Soule, falling leaves at Brorein.
  const BIRD = "M0 14 C10 2 22 2 30 14 C38 2 50 2 60 14 C48 10 40 12 34 20 L30 24 L26 20 C20 12 12 10 0 14 Z";
  const LEAF = "M2 15 C16 -3 40 -1 52 13 L60 15 L52 17 C40 31 16 33 2 15 Z";
  const BITS = {
  };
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
    const fill = document.createElement("div");
    fill.className = "intro-bit";
    fill.style.cssText = "left:" + (rect.left + rect.width / 2 - W / 2) + "px;top:" + (rect.top + rect.height / 2 - H / 2) + "px;width:" + W + "px;height:" + H + "px;opacity:0;background:linear-gradient(180deg,#fcb712 0,#fcb712 52%,#e86c1e 52%,#e86c1e 100%);-webkit-mask:url(/assets/camps/cojb.png) center/100% 100% no-repeat;mask:url(/assets/camps/cojb.png) center/100% 100% no-repeat";
    intro.insertBefore(fill, logo);
    fill.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, delay: dur - 900, easing: "ease-in", fill: "both" });
    const fade = done_.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: dur - 200, easing: "ease-in-out", fill: "both" });
    fade.finished.then(() => { if (!done) { logo.src = fullLogo.src; done_.remove(); } }).catch(() => {});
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
        if (part.dir && part.piv) {
          // Black filler under a flapping wing: a copy of the wing, left still and clipped to the shoulder, so the root never opens onto the sky.
          const clip = document.createElementNS(NS, "clipPath"), disc = document.createElementNS(NS, "circle"), id = "wf" + bi + "-" + part.x;
          clip.id = id; disc.setAttribute("cx", part.piv[0]); disc.setAttribute("cy", part.piv[1]); disc.setAttribute("r", part.fill || 46); clip.append(disc);
          const under = document.createElementNS(NS, "image");
          under.setAttribute("href", "/assets/camps/" + (/b1/.test(part.f) ? part.f.replace(".png", "-k.png") : part.f)); // the black bird gets a black filler; the white crane keeps its own colours
          under.setAttribute("x", part.x); under.setAttribute("y", part.y); under.setAttribute("width", part.w); under.setAttribute("height", part.h);
          under.setAttribute("clip-path", "url(#" + id + ")");
          g.append(clip, under);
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
          frames.push({ transform: part.sy ? "scale(1," + (1 + part.sy * env * beat).toFixed(3) + ")" : "rotate(" + (part.dir * part.amp * env * beat).toFixed(2) + "deg)", offset: t });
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

  // Home page: the patch's sun is lifted off the patch and rises from under the water, behind the bridge, then the whole patch takes over.
  function patchSunrise() {
    const NS = "http://www.w3.org/2000/svg", rect = logo.getBoundingClientRect(), W = logo.offsetWidth, H = logo.offsetHeight;
    if (!W || !H) return;
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 800 364"); svg.setAttribute("width", W); svg.setAttribute("height", H);
    svg.setAttribute("class", "intro-bit intro-patch");
    svg.style.cssText = "left:" + (rect.left + rect.width / 2 - W / 2) + "px;top:" + (rect.top + rect.height / 2 - H / 2) + "px;overflow:visible";
    svg.innerHTML = '<defs><clipPath id="csun"><circle cx="399" cy="238" r="134"/></clipPath><clipPath id="cwater"><rect x="0" y="0" width="800" height="226"/></clipPath></defs>' +
      '<g clip-path="url(#cwater)"><image class="crays" href="/assets/camps/council-rays.png" width="800" height="364"/><g clip-path="url(#csun)"><image class="csun" href="/assets/camps/council-sun.png" width="800" height="364"/></g></g>' +
      '<image href="/assets/camps/council-top.png" width="800" height="364"/>';
    intro.insertBefore(svg, logo.nextSibling);
    const opt = { duration: 3400, delay: 400, easing: "cubic-bezier(.3,.1,.2,1)", fill: "both" };
    svg.querySelector(".crays").animate([{ transform: "translateY(36px)", opacity: 0 }, { transform: "translateY(0)", opacity: 1 }], opt);
    const rise = svg.querySelector(".csun").animate([{ transform: "translateY(140px)" }, { transform: "translateY(0)" }], { duration: 3400, delay: 400, easing: "cubic-bezier(.3,.1,.2,1)", fill: "both" });
    rise.finished.then(() => { if (done) return; logo.src = fullLogo.src; setTimeout(() => svg.remove(), 120); }).catch(() => {});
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
    const holder = node("g", { transform: "translate(" + TIP[0] + " " + TIP[1] + ")" }, arrow); // the arrow is already drawn at its own angle
    // The flight is animated on an outer group so it moves along the screen line, not along the arrow's rotated axes.
    const mover = node("g", { opacity: 0 }, holder);
    // The full logo (its flames and its arrow) sits invisible under the effects and fades in as the arrow lands.
    const full = node("image", { href: fullLogo.src, x: 0, y: 0, width: 640, height: 671, opacity: 0 });
    svg.append(full, glow, flame, mover);
    intro.insertBefore(svg, logo.nextSibling);
    // Fly in: start far down the arrow's own line, swing slightly, and arrive tip-first.
    const D = 1100, sx = ux * D, sy = uy * D, bow = 0; // straight along its own line
    const at = (f, lift) => "translate(" + sx * f + "px," + (sy * f - lift) + "px)"; // f: 1 at the start, 0 at the tip
    const fly = mover.animate(
      [
        { transform: at(1, bow * 0.2), opacity: 0 },
        { transform: at(0.8, bow * 0.5), opacity: 1, offset: 0.12 },
        { transform: at(0.35, bow * 0.45), opacity: 1, offset: 0.62 },
        { transform: at(0, 0), opacity: 1 },
      ],
      { duration: 1100, delay: 350, easing: "cubic-bezier(.4,0,.8,.7)", fill: "both" }
    );
    // Embers shed along the way.
    for (let i = 0; i < 14; i++) {
      const f = 0.95 - (i / 14) * 0.95, x = TIP[0] + sx * f, y = TIP[1] + sy * f - bow * 0.5 * Math.sin(Math.PI * (1 - f) * 0.9 + 0.2) * 0.9;
      const ember = node("circle", { cx: x, cy: y, r: 3 + (i % 3), fill: i % 2 ? "#ffd23f" : "#fb9a1c", opacity: 0 });
      svg.append(ember);
      ember.animate([{ opacity: 0 }, { opacity: 0.9, offset: 0.2 }, { opacity: 0, transform: "translate(-16px," + (30 + i * 3) + "px)" }], { duration: 700, delay: 350 + (1 - f) * 1000, fill: "both" });
    }
    // Impact: the glow flashes, the flame leaps up from the tip and settles, then it all gives way to the logo's own.
    const hit = 350 + 1100;
    // The flames along the bottom catch from the arrow, slowly: embers to full fire.
    const fire = intro.querySelector(".intro-fire");
    if (fire) {
      // Nothing burns until the arrow lands. Then the fire catches, embers to flame.
      const ignite = [{ opacity: 0, transform: "scaleY(.3)", filter: "brightness(.3) saturate(.7)" }, { opacity: 1, transform: "scaleY(.65)", filter: "brightness(.7) saturate(1)", offset: 0.3 }, { opacity: 1, transform: "scaleY(1)", filter: "brightness(1) saturate(1)" }];
      fire.animate(ignite, { duration: 2600, delay: hit, easing: "ease-in-out", fill: "both" });
      if (raining) {
        // Rain at camp: the fire dies back slowly (faster in a storm) and smoke takes its place.
        window.introDied = true; // the page behind starts with the fire already out
        const start = hit + 1800, dur = raining === "storm" ? 3200 : 5200;
        fire.style.transformOrigin = "50% 100%";
        fire.animate([{ transform: "scaleY(1)", opacity: 1, filter: "brightness(1)" }, { transform: "scaleY(.6)", opacity: 0.9, filter: "brightness(.7)", offset: 0.55 }, { transform: "scaleY(.15)", opacity: 0, filter: "brightness(.35)" }], { duration: dur, delay: start, easing: "ease-in", fill: "forwards" });
        const smoke = wx.smoke();
        smoke.classList.add("intro-bit");
        smoke.style.cssText += ";top:auto;left:0;right:0;bottom:0;height:34vh;opacity:0";
        intro.insertBefore(smoke, logo);
        smoke.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur, delay: start, easing: "ease-in", fill: "forwards" });
      }
    }
    // The arrow lights the flame first; once that is burning, the full logo (the rest of the flames, and the logo's own arrow) fades in over the bare one, same size and position, and replaces it for the glide.
    full.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1100, delay: hit + 900, easing: "ease-in-out", fill: "both" }).finished.then(() => { if (!done) logo.src = fullLogo.src; }).catch(() => {});
    glow.animate([{ opacity: 0, transform: "scale(.3)" }, { opacity: 1, transform: "scale(1.6)", offset: 0.25 }, { opacity: 0, transform: "scale(4)" }], { duration: 650, delay: hit - 80, fill: "both" }).onfinish = () => glow.remove();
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
      { duration: 2200, delay: hit - 40, fill: "both", easing: "ease-out" }
    );
    arrow.animate([{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], { duration: 1500, delay: hit, fill: "both" });
    // Sparks thrown off by the impact.
    for (let i = 0; i < 16; i++) {
      const ang = (-170 + i * 22 + (i % 3) * 7) * (Math.PI / 180), far = 50 + (i % 5) * 22;
      const spark = node("circle", { cx: TIP[0], cy: TIP[1], r: 2.4 + (i % 3) * 0.8, fill: i % 2 ? "#ffe27a" : "#ff8a1c", opacity: 0 });
      svg.append(spark);
      spark.animate([{ opacity: 1, transform: "translate(0,0)" }, { opacity: 0, transform: "translate(" + Math.cos(ang) * far + "px," + (Math.sin(ang) * far - 20) + "px)" }], { duration: 700 + (i % 4) * 120, delay: hit, easing: "ease-out", fill: "both" });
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
    if (raining && camp === "fasr" && !extended) { extended = true; return setTimeout(move, raining === "storm" ? 2800 : 4800); }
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
    watchRain();
    const flames = document.querySelector(".hero .flames");
    if (done || !flames) return finish();
    const fire = flames.cloneNode(true);
    fire.setAttribute("class", "intro-fire");
    intro.insertBefore(fire, logo);
    // At Flaming Arrow the fire along the bottom starts as low, dark embers and is set alight by the arrow (see patchArrow).
    if (camp === "fasr") { fire.style.transformOrigin = "50% 100%"; fire.style.transform = "scaleY(.3)"; fire.style.opacity = "0"; fire.style.filter = "brightness(.3) saturate(.7)"; }
    (logo.decode ? logo.decode() : Promise.resolve()).catch(() => {}).then(() => assetsReady).then(() => { if (camp === "fasr" && !done) patchArrow(); else if (BIRDS[camp] && !done) patchBirds(); else if (camp === "cojb" && !done) sunset(); else if (camp === "council" && !done) patchSunrise(); setTimeout(move, HOLD); });
  });
})();
