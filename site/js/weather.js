"use strict";
// Header weather, thunderstorm banner and forecast section (the weekend, or 3 days from the next camp event on a weekday). A missing banner never means "safe".
(function () {
  const hero = document.querySelector("header.hero");
  const unavailable = () => el("p", "", "The forecast is not available right now.");
  const time = (iso) => new Date(iso).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).replace(":00", "");
  const when = (iso) => time(iso) + (iso.slice(0, 10) === today() ? " today" : iso.slice(0, 10) === addDays(today(), 1) ? " tomorrow" : "");
  let layer = null, layerKey = "", events = [];
  const MEETING = /roundtable|committee|meeting|training/i; // district business is not a camp event to plan weather for
  const isWeekend = (date) => [0, 6].includes(new Date(date + "T12:00:00").getDay());

  // The days to show: a camp event that touches a weekday wins (its first 3 days); otherwise the weekend.
  function pick(days) {
    const dates = days.map((d) => d.date), first = dates[0], last = dates[dates.length - 1];
    const weekdayEvent = events
      .filter((e) => !MEETING.test(e.title) && e.end >= first && e.start <= last)
      .sort((a, b) => a.start.localeCompare(b.start))
      .find((e) => dates.some((d) => d >= e.start && d <= e.end && !isWeekend(d)));
    if (weekdayEvent) {
      const from = dates.find((d) => d >= weekdayEvent.start) || first;
      return { title: "Forecast for " + weekdayEvent.title, days: days.filter((d) => d.date >= from).slice(0, 3) };
    }
    // Friday night, Saturday and Sunday; on a Sunday, the coming weekend.
    const sunday = new Date().getDay() === 0;
    const sat = days.find((d) => new Date(d.date + "T12:00:00").getDay() === 6);
    const sun = days.find((d) => new Date(d.date + "T12:00:00").getDay() === 0 && !(d.date === today() && sunday && sat));
    const fri = sat && days.find((d) => d.date === addDays(sat.date, -1) && d.evening);
    const weekend = [fri && { ...fri, friday: true }, sat, sun && (!sat || sun.date === addDays(sat.date, 1)) && sun].filter(Boolean);
    return { title: "Weekend forecast", days: weekend.length ? weekend : days.filter((d) => isWeekend(d.date)).slice(0, 2) };
  }

  // Show an element by growing it open, so the page eases down instead of jumping. Only when it was hidden; not for reduced motion.
  const reveal = (el, show) => {
    const was = el.hidden;
    el.hidden = !show;
    if (!show || !was || !el.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const h = el.offsetHeight;
    el.style.overflow = "hidden";
    el.animate([{ height: "0px", opacity: 0, marginTop: 0, marginBottom: 0, paddingTop: 0, paddingBottom: 0 }, { height: h + "px", opacity: 1 }], { duration: 600, easing: "ease-out" }).finished
      .catch(() => {}).then(() => { el.style.overflow = ""; });
  };


  // Windy or stormy: the camp description loses a letter at a time to the wind. Each one tumbles off, then comes back.
  let gustTimer = null, gustText = null, gustDone = false;
  function gusts(on) {
    const p = hero && hero.querySelector(".wrap > p:not(.wx-now)");
    if (!p || !p.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!on) {
      clearTimeout(gustTimer); gustTimer = null; gustDone = false;
      if (gustText !== null) { p.textContent = gustText; gustText = null; }
      return;
    }
    if (gustTimer || gustDone) return;
    gustText = p.textContent;
    p.textContent = "";
    const sr = document.createElement("span");
    sr.className = "sr-only";
    sr.textContent = gustText;
    const vis = document.createElement("span");
    vis.setAttribute("aria-hidden", "true");
    const letters = [];
    gustText.split(" ").forEach((word, i, all) => {
      const w = document.createElement("span");
      w.style.cssText = "display:inline-block;white-space:nowrap";
      for (const ch of word) { const l = document.createElement("span"); l.textContent = ch; l.style.display = "inline-block"; w.append(l); letters.push(l); }
      vis.append(w);
      if (i < all.length - 1) vis.append(" ");
    });
    p.append(sr, vis);
    // One letter at a time, in random order, spread over the first minute so the whole line is gone by then. They do not come back.
    const order = letters.slice().sort(() => Math.random() - 0.5);
    const storm = document.body.classList.contains("wx-storming");
    const span = (storm ? 15000 : 26000) / order.length;
    let k = 0;
    (function blow() {
      gustTimer = setTimeout(() => {
        const l = order[k++];
        const dx = 160 + Math.random() * 220, dy = -50 + Math.random() * 90, r = 90 + Math.random() * 250;
        l.animate([
          { transform: "none", opacity: 1 },
          { transform: "translate(" + dx * 0.15 + "px," + dy * 0.1 + "px) rotate(" + r * 0.1 + "deg)", opacity: 1, offset: 0.12 },
          { transform: "translate(" + dx + "px," + dy + "px) rotate(" + r + "deg)", opacity: 0 },
        ], { duration: 1600, easing: "ease-in", fill: "forwards" });
        if (k < order.length) blow(); else { gustTimer = null; gustDone = true; }
      }, k === 0 ? 2000 : span * (0.75 + Math.random() * 0.5));
    })();
  }

  // Windy: the fire along the bottom of the header leans and streams with the wind, and is slowly blown out from left to right,
  // then catches again.
  let windy = false;
  function windFire(on) {
    const flames = hero && hero.querySelector(":scope > .flames");
    if (!flames || !flames.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (on === windy) return;
    windy = on;
    if (!on) { (flames._wind || []).forEach((a) => a.cancel()); flames._wind = null; if (flames._windCleanup) flames._windCleanup(); return; }
    const grad = "linear-gradient(to right, transparent 0, transparent 45%, #000 55%, #000 100%)";
    flames.style.webkitMaskImage = flames.style.maskImage = grad;
    flames.style.webkitMaskSize = flames.style.maskSize = "300% 100%";
    flames.style.webkitMaskRepeat = flames.style.maskRepeat = "no-repeat";
    const lit = "85% 0", out = "15% 0";
    const sweep = flames.animate([
      { maskPosition: lit, webkitMaskPosition: lit, opacity: 1, transform: "scaleY(1)", offset: 0 },
      { maskPosition: lit, webkitMaskPosition: lit, opacity: 1, transform: "scaleY(1)", offset: 0.25 },
      { maskPosition: out, webkitMaskPosition: out, opacity: 1, transform: "scaleY(.9)", offset: 0.62 },
      { maskPosition: out, webkitMaskPosition: out, opacity: 0, transform: "scaleY(.9)", offset: 0.68 },
      { maskPosition: lit, webkitMaskPosition: lit, opacity: 0, transform: "scaleY(.3)", offset: 0.76 },
      { maskPosition: lit, webkitMaskPosition: lit, opacity: 1, transform: "scaleY(1)", offset: 0.86 },
      { maskPosition: lit, webkitMaskPosition: lit, opacity: 1, transform: "scaleY(1)", offset: 1 },
    ], { duration: 44000, iterations: Infinity, easing: "ease-in-out" });
    sweep.__flames = true;
    flames.style.transformOrigin = "50% 100%";
    // Each layer of flame leans downwind by a different, wavering amount.
    const lean = [...flames.querySelectorAll("path")].map((path, i) => {
      path.style.transformBox = "view-box";
      path.style.transformOrigin = "50% 100%";
      const a = 28 + i * 6, b = a + 14 + i * 3;
      return path.animate([
        { transform: "skewX(-" + a + "deg) scaleY(.92)" },
        { transform: "skewX(-" + b + "deg) scaleY(.82)", offset: 0.5 },
        { transform: "skewX(-" + (a + 4) + "deg) scaleY(.95)" },
      ], { duration: 1500 - i * 350, delay: -i * 400, iterations: Infinity, easing: "ease-in-out" });
    });
    flames._wind = [sweep, ...lean];
    flames._windCleanup = () => { flames.style.webkitMaskImage = flames.style.maskImage = ""; flames.style.transformOrigin = ""; };
  }


  const CAMP = document.body.dataset.camp;

  // The fire never stands still: each layer of flame flickers all the time (the wind and rain effects take over when they apply).
  function flicker() {
    const flames = hero && hero.querySelector(":scope > .flames");
    if (!flames || !flames.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    [...flames.querySelectorAll("path")].forEach((path, i) => {
      path.style.transformBox = "view-box";
      path.style.transformOrigin = "50% 100%";
      path.animate([
        { transform: "scaleY(1) skewX(0deg)" },
        { transform: "scaleY(" + (1.12 - i * 0.02) + ") skewX(" + (i % 2 ? 3 : -3) + "deg)", offset: 0.35 },
        { transform: "scaleY(" + (0.9 + i * 0.02) + ") skewX(" + (i % 2 ? -4 : 4) + "deg)", offset: 0.7 },
        { transform: "scaleY(1) skewX(0deg)" },
      ], { duration: 1100 + i * 330, delay: -i * 500, iterations: Infinity, easing: "ease-in-out" });
    });
  }

  // Fog everywhere swallows the logo and the camp description; at Flaming Arrow it also hides the fire so only its glow shows through.
  function fogged(on) {
    if (!hero) return;
    hero.classList.toggle("wx-fogged", on);
    hero.classList.toggle("wx-fire-glow", on && CAMP === "fasr");
  }

  // Wind: after ten seconds the logo starts to swing on its bottom edge, harder and harder, until a minute in it is blown away.
  // Then it drifts back and it starts over, for as long as the wind lasts.
  let windToken = 0;
  function windLogo(on, fast) {
    const logo = hero && hero.querySelector(".wrap > .logo");
    if (!logo || !logo.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (on === !!logo._windOn) return;
    logo._windOn = on;
    const token = ++windToken;
    (logo._windAnims || []).forEach((a) => a.cancel());
    logo._windAnims = [];
    if (!on) { logo.style.transformOrigin = ""; return; }
    const alive = () => token === windToken;
    const run = (kf, opt) => { const a = logo.animate(kf, opt); logo._windAnims.push(a); return a.finished.catch(() => {}); };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    // Once per spell of wind, and all within a minute: still for 3s, swinging wider for 24s, blown away at ~29s, all done by 30s and gone for good.
    (async function once() {
      logo.style.transformOrigin = "50% 100%";
      const k = fast ? 0.5 : 1; // a storm does it all in about half the time, like the letters
      await wait(3000 * k);
      if (!alive()) return;
      const N = 720, frames = [];
      let last = 0;
      for (let i = 0; i <= N; i++) {
        const t = i / N, amp = 3 + 42 * t * t; // swings wider as the wind picks up
        // Smooth sine (many frames, no kinks), leaning mostly one way; the swing back to the left eases off gently instead of stopping dead.
        const s = Math.sin(t * 8 * 2 * Math.PI);
        const angle = amp * (0.55 * s + 0.45 - 0.08 * s * s);
        last = angle;
        frames.push({ transform: "translate(0,0) rotate(" + angle.toFixed(2) + "deg)", offset: t });
      }
      await run(frames, { duration: 24000 * k, easing: "linear", fill: "forwards" });
      if (!alive()) return;
      // It carries on turning the same way (clockwise) as it is torn off and tumbles away.
      await run([{ transform: "translate(0,0) rotate(" + last.toFixed(2) + "deg)", opacity: 1 }, { transform: "translate(140vw,-70vh) rotate(" + (last + 540).toFixed(2) + "deg)", opacity: 0 }], { duration: 2200, easing: "cubic-bezier(.5,0,1,.6)", fill: "forwards" });
      // Gone for good (until the weather changes or the page is reloaded).
    })();
  }

  // Camp Soule: a lighthouse behind the logo, seen from the side. Its beam turns in a flat circle at the height of the lamp, so we see it
  // as a streak that sweeps out to one side, shrinks to a flash as it swings toward us, goes out the other side, and passes behind the logo.
  function lighthouse() {
    const logo = hero && hero.querySelector(".wrap > .logo");
    if (CAMP !== "cs" || !logo) return;
    // Everything sits behind the logo. A dark copy of the logo's shape sits over the beam, so the logo blocks the light behind it.
    const box = document.createElement("div");
    box.className = "lh";
    box.setAttribute("aria-hidden", "true");
    box.innerHTML = '<div class="lh-glow"></div><div class="lh-beam"></div>';
    const block = document.createElement("img");
    block.className = "lh-block";
    block.alt = "";
    block.src = logo.currentSrc || logo.src;
    box.append(block);
    hero.insertBefore(box, hero.firstChild);
    const place = () => {
      const h = hero.getBoundingClientRect(), l = logo.getBoundingClientRect();
      box.style.setProperty("--lx", l.left - h.left + l.width / 2 + "px");
      box.style.setProperty("--ly", l.top - h.top + l.height * 0.36 + "px");
      block.style.cssText = "left:" + (l.left - h.left) + "px;top:" + (l.top - h.top) + "px;width:" + l.width + "px;height:" + l.height + "px";
      if (!block.src.endsWith(logo.currentSrc || logo.src)) block.src = logo.currentSrc || logo.src;
    };
    place();
    window.addEventListener("resize", place);
    logo.addEventListener("load", place);
    if (window.ResizeObserver) new ResizeObserver(place).observe(hero);
    if (!hero.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const N = 90, PERIOD = 9000;
    const frames = (el, fn) => el.animate(Array.from({ length: N + 1 }, (_, i) => fn(i / N * 2 * Math.PI, i / N)), { duration: PERIOD, iterations: Infinity, easing: "linear" });
    // The beam turns in a flat circle: it streaks out to a side, closes to a point as it swings toward or away from us, and comes out the other side.
    frames(box.querySelector(".lh-beam"), (th, o) => ({ transform: "scaleX(" + Math.cos(th).toFixed(3) + ")", offset: o }));
    // As it swings toward us the lamp flares behind the logo.
    frames(box.querySelector(".lh-glow"), (th, o) => ({ opacity: (0.3 + 0.7 * Math.pow(Math.max(0, Math.sin(th)), 2)).toFixed(3), transform: "scale(" + (0.9 + 0.4 * Math.max(0, Math.sin(th))).toFixed(3) + ")", offset: o }));
  }


  // The artwork along the bottom of the header moves like what it is, and answers the weather (Flaming Arrow's is fire, handled above):
  // Camp Soule's water rolls, and swells into big waves in wind; Sand Hill's sawgrass sways and bends downwind; Brorein's oaks stir and lean.
  // Every layer has its own pace and phase so nothing moves in step.
  let edgeKind = null;
  // Sand Hill: in rain the water along the bottom rises slowly until it's just over the reeds, and drains away when the rain stops.
  // (Its shape runs well below the strip, out of sight, so it can slide up without a gap underneath.)
  function flood(wet, kind) {
    const g = hero && hero.querySelector(":scope > .flames .flood");
    if (!g || !!g.dataset.up === wet) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const now = getComputedStyle(g).transform, from = now && now !== "none" ? now : "translateY(0)";
    if (g._rise) g._rise.cancel();
    if (wet) g.dataset.up = "1"; else delete g.dataset.up;
    const to = wet ? "translateY(-47px)" : "translateY(0)", op = wet ? 0.88 : 1;
    g._rise = g.animate([{ transform: from, opacity: getComputedStyle(g).opacity }, { transform: to, opacity: op }],
      { duration: calm ? 1 : wet ? (kind === "storm" ? 30000 : 60000) : 20000, easing: "ease-in-out", fill: "forwards" });
  }

  function edgeMotion(kind) {
    const svg = hero && hero.querySelector(":scope > .flames");
    if (!svg || CAMP === "fasr" || !svg.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const level = kind === "storm" ? 2 : kind === "windy" ? 1 : kind === "rain" ? 0.5 : 0; // how hard the weather is blowing
    if (level === edgeKind) return;
    edgeKind = level;
    (svg._edge || []).forEach((a) => a.cancel());
    svg._edge = [];
    svg.style.overflow = CAMP === "cs" && level >= 1 ? "visible" : "";
    // Wider than the screen while it moves, so the swaying edge art never shows its own left or right end (seen on wide desktops).
    const pad = CAMP === "cs" ? 1000 : 480; // the water sways furthest, so it gets the most spare width
    svg.style.width = level > 0 ? "calc(100% + " + pad + "px)" : "";
    svg.style.maxWidth = level > 0 ? "none" : "";
    svg.style.marginLeft = level > 0 ? -pad / 2 + "px" : "";
    svg.style.zIndex = CAMP === "cs" && level >= 1 ? "0" : ""; // big waves swell up behind the buttons, not over them
    const r = (i, salt) => { const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return x - Math.floor(x); };
    [...svg.querySelectorAll("path")].forEach((path, i) => {
      path.style.transformBox = "view-box";
      path.style.transformOrigin = "50% 100%";
      const add = (kf, dur, salt) => svg._edge.push(path.animate(kf, { duration: dur, delay: -r(i, salt) * dur, iterations: Infinity, easing: "ease-in-out", direction: "alternate" }));
      if (CAMP === "cs") { // water
        const sway = 40 + i * 25 + level * 110, heave = 1 + level * 0.55 + i * 0.05;
        add([{ translate: -sway + "px 0" }, { translate: sway + "px 0" }], (8 - level * 2.2) * (0.8 + r(i, 1) * 0.5) * 1000, 1);
        add([{ scale: "1 " + (0.92 - level * 0.08) }, { scale: "1 " + heave }], (4.2 - level * 1.2) * (0.8 + r(i, 2) * 0.5) * 1000, 2);
      } else if (CAMP === "shsr") { // sawgrass
        const lean = level * -9, amp = 2.5 + level * 6 + i;
        add([{ transform: "skewX(" + (lean - amp) + "deg)" }, { transform: "skewX(" + (lean + amp * 0.6) + "deg) scaleY(" + (1 - level * 0.05) + ")" }], (3.2 - level * 1.1) * (0.7 + r(i, 3) * 0.6) * 1000, 3);
      } else { // cojb, oaks
        const lean = level * -5, amp = 0.9 + level * 3.5;
        add([{ transform: "skewX(" + (lean - amp) + "deg) scaleY(1)" }, { transform: "skewX(" + (lean + amp) + "deg) scaleY(" + (1 + 0.02 + level * 0.03) + ")" }], (6 - level * 1.8) * (0.7 + r(i, 4) * 0.6) * 1000, 4);
      }
    });
  }

  function draw(data) {
    const ok = data.state === "ok";
    const storm = ok && data.storm && Date.parse(data.storm.end) > Date.now() ? data.storm : null;
    if (storm) {
      const start = Date.parse(storm.start) <= Date.now() ? "In the forecast now" : "Around " + when(storm.start);
      const text = start + ", until about " + when(storm.end) + (storm.chance ? " · " + storm.chance + "% chance of precipitation" : "") + (storm.preview ? " (preview)" : "");
      if ($("stormWhen").textContent !== text) $("stormWhen").textContent = text; // do not make screen readers repeat it
    }
    reveal($("storm"), !!storm); // after the text is in, so its height is known
    // Tell alerts.js what the forecast says, so the storm monitor's forecast notice isn't shown as a second banner.
    // Only when the forecast loaded: if it didn't, that notice stays up (a missing banner never means safe).
    const said = ok ? (storm ? "on" : "off") : "";
    if (document.body.dataset.stormBanner !== said) {
      if (said) document.body.dataset.stormBanner = said;
      else delete document.body.dataset.stormBanner;
      document.dispatchEvent(new Event("stormbanner"));
    }

    const key = ok ? data.current.kind + data.current.night : "";
    if (key !== layerKey) {
      if (layer) layer.remove();
      layer = ok ? wx.scene(data.current) : null;
      if (layer) hero.prepend(layer);
      layerKey = key;
    }
    // Rain puts out the fire along the bottom of the header (Flaming Arrow): smoke instead of flames.
    // Only Flaming Arrow's strip is a fire; the other camps' strips (water, reeds, pines) have their own weather (see flood, edgeMotion).
    const flames = CAMP === "fasr" && hero && hero.querySelector(":scope > .flames");
    if (flames) {
      const rain = ok && (data.current.kind === "rain" || data.current.kind === "storm");
      const haze = hero.querySelector(":scope > .wx-smoke");
      if (rain && !flames.dataset.dying) {
        // The fire dies down gradually: about 30 seconds in rain, half that in a storm. It shrinks and dims in stages,
        // flaring up a couple of times on the way, while the smoke thickens. If the intro already had it sputtering, carry on from there.
        const dur = data.current.kind === "storm" ? 15000 : 30000, from = window.introSputter ? 0.9 : 1;
        flames.dataset.dying = "1";
        flames.style.transformOrigin = "50% 100%";
        flames._die = flames.animate([
          { transform: "scaleY(" + from + ")", opacity: 1, filter: "brightness(" + (from === 1 ? 1 : 0.88) + ")" },
          { transform: "scaleY(.8)", opacity: 1, filter: "brightness(.85)", offset: 0.18 },
          { transform: "scaleY(.9)", opacity: 1, filter: "brightness(.95)", offset: 0.24 },
          { transform: "scaleY(.6)", opacity: 0.92, filter: "brightness(.72)", offset: 0.45 },
          { transform: "scaleY(.68)", opacity: 0.95, filter: "brightness(.8)", offset: 0.51 },
          { transform: "scaleY(.38)", opacity: 0.75, filter: "brightness(.55)", offset: 0.72 },
          { transform: "scaleY(.18)", opacity: 0.4, filter: "brightness(.42)", offset: 0.88 },
          { transform: "scaleY(.08)", opacity: 0, filter: "brightness(.35)" },
        ], { duration: dur, easing: "linear", fill: "forwards" });
        const smoke = wx.smoke();
        smoke.animate([{ opacity: window.introSputter ? 0.15 : 0 }, { opacity: 0.5, offset: 0.5 }, { opacity: 1 }], { duration: dur, easing: "ease-in", fill: "both" });
        hero.append(smoke);
      } else if (!rain && flames.dataset.dying) {
        delete flames.dataset.dying;
        flames.style.opacity = "";
        if (flames._die) flames._die.cancel();
        if (haze) haze.remove();
      }
    }
    const kindNow = ok ? data.current.kind : "";
    document.body.classList.toggle("wx-storming", kindNow === "storm");
    gusts(kindNow === "windy" || kindNow === "storm");
    windFire(kindNow === "windy" && CAMP === "fasr"); // only fire is blown out
    if (CAMP === "shsr") flood(kindNow === "rain" || kindNow === "storm", kindNow);
    edgeMotion(kindNow);
    windLogo(kindNow === "windy" || kindNow === "storm", kindNow === "storm");
    fogged(kindNow === "fog");
    hero && hero.classList.toggle("wx-lighthouse", CAMP === "cs" && (kindNow === "fog" || (ok && data.current.night))); // Soule's lighthouse shines at night and in fog
    // Brorein's sky follows the time of day: gold and orange around sunset, deep oak green with fireflies at night.
    if (CAMP === "cojb" && hero) {
      const hr = new Date().getHours() + new Date().getMinutes() / 60, night = ok && data.current.night;
      hero.classList.toggle("tod-night", !!night);
      hero.classList.toggle("tod-dusk", !night && hr >= 17 && hr < 20.5);
    }
    // The holiday ornaments feel the weather too: wider, faster swings and a lean downwind as it gets windier.
    const wxr = document.documentElement.style, lvl = { windy: [3.5, 1.8, 7], storm: [6, 2.8, 12], rain: [1.5, 1.2, 0] }[kindNow] || [1, 1, 0];
    wxr.setProperty("--wx-wind", lvl[0]); wxr.setProperty("--wx-speed", lvl[1]); wxr.setProperty("--wx-lean", lvl[2] + "deg");
    window.campKind = kindNow;
    window.campNight = !!(ok && data.current.night);
    window.campTemp = ok && Number.isFinite(+data.current.temp) ? +data.current.temp : undefined;
    if (ok) $("wxNow").replaceChildren(wx.badge(data.current));
    reveal($("wxNow"), ok); // after the badge is in, so its height is known

    if (!ok) return $("wxDays").replaceChildren(unavailable());
    const shown = pick(data.days);
    $("fcTitle").textContent = shown.title;
    $("wxDays").replaceChildren(...shown.days.map((d) => {
      const card = el("div", "torn wx-day");
      if (d.friday) {
        card.append(el("h3", "", "Friday night"), wx.icon(d.evening.kind, true), el("p", "", d.evening.text),
          el("p", "wx-temps", "Low " + d.evening.low + "°"), el("p", "small", d.evening.chance + "% chance of precipitation"));
        return card;
      }
      const name = d.date === today() ? (d.night ? "Tonight" : "Rest of today") : fmt(d.date, { weekday: "long", month: "short", day: "numeric" });
      card.append(el("h3", "", name), wx.icon(d.kind, d.night), el("p", "", d.text),
        el("p", "wx-temps", "High " + d.high + "° · Low " + d.low + "°"),
        el("p", "small", d.chance + "% chance of precipitation"));
      return card;
    }));
  }

  // The camp's opening animation plays first; weather appears when it is done.
  window.campEvents.catch(() => []).then((list) => { events = list; });
  if (CAMP === "fasr") flicker();
  lighthouse();
  Promise.all([window.campWeather, window.introDone, window.campEvents.catch(() => [])]).then(([data]) => draw(data));
  setInterval(() => getWeather().then(draw), 10 * 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) getWeather().then(draw); });
})();
