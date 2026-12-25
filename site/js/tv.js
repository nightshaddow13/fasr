"use strict";
// Camp TV slideshow: /tv.html?camp=fasr. Plays the camp's pictures full screen, one after another, forever.
// The server sends the seconds per picture, the fit and which pictures show today (lib/slides.js). This page checks
// for changes every minute and picks them up at the next picture, so nobody has to touch the TV after setting it up.
// Keys (most TV remotes send these): right or left arrow steps, space or OK pauses, F toggles full screen.
(() => {
  const $ = (id) => document.getElementById(id);
  const CAMPS = { fasr: "Flaming Arrow", shsr: "Sand Hill", cs: "Soule", cojb: "Brorein" };
  const asked = new URLSearchParams(location.search).get("camp");
  const camp = CAMPS[asked] ? asked : "fasr";
  const CHECK_MS = 60000; // how often to look for changes
  const RELOAD_MS = 24 * 3600000; // reload once a day to pick up site updates
  const opened = Date.now();
  $("emptyLogo").src = camp === "fasr" ? "/assets/logo.png" : "/assets/camps/" + camp + ".png";

  let show = null; // { cycle, fit, version, slides }
  let at = -1, timer = 0, paused = false, front = $("a"), back = $("b");

  async function check() {
    try {
      const r = await fetch("/api/slides/" + camp, { cache: "no-cache" });
      if (!r.ok) return;
      const d = await r.json();
      if (show && d.version === show.version && d.slides.length === show.slides.length && d.slides.every((s, i) => s.id === show.slides[i].id)) return;
      const current = show && show.slides[at];
      show = d;
      at = current ? show.slides.findIndex((s) => s.id === current.id) : -1; // carry on from the same picture
      if (!show.slides.length) return blank();
      $("empty").hidden = true;
      if (!timer && !paused) next(1);
    } catch (e) { /* offline: keep showing what we have */ }
  }

  function blank() {
    clearTimeout(timer); timer = 0;
    front.classList.remove("on"); back.classList.remove("on");
    $("caption").hidden = true;
    $("empty").hidden = false;
  }

  // Shows the picture `step` places on (1 next, -1 back), once it has loaded; a picture that won't load is skipped.
  async function next(step, tries = 0) {
    clearTimeout(timer); timer = 0;
    if (!show || !show.slides.length) return blank();
    if (Date.now() - opened > RELOAD_MS && navigator.onLine !== false) return location.reload();
    at = (at + step + show.slides.length) % show.slides.length;
    const slide = show.slides[at];
    back.className = "slide" + (show.fit === "cover" ? " cover" : "");
    back.src = slide.src;
    try {
      await back.decode();
    } catch (e) {
      if (tries < show.slides.length) return next(step > 0 ? 1 : -1, tries + 1);
      timer = setTimeout(() => next(1), 15000); // none load: try again soon
      return;
    }
    back.classList.add("on");
    front.classList.remove("on");
    [front, back] = [back, front];
    const cap = $("caption");
    cap.textContent = slide.caption || "";
    cap.hidden = !slide.caption;
    if (show.slides[(at + 1) % show.slides.length]) new Image().src = show.slides[(at + 1) % show.slides.length].src; // ready the next one
    if (!paused) timer = setTimeout(() => next(1), show.cycle * 1000);
  }

  function pause(on) {
    paused = on;
    $("paused").hidden = !on;
    if (on) { clearTimeout(timer); timer = 0; } else next(1);
  }

  const full = () => {
    const root = document.documentElement;
    const p = document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen ? root.requestFullscreen() : null;
    if (p && p.catch) p.catch(() => {});
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === "PageDown") next(1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp" || e.key === "PageUp") next(-1);
    else if (e.key === " " || e.key === "Enter" || e.key === "MediaPlayPause") pause(!paused);
    else if (e.key === "f" || e.key === "F") full();
    else return;
    e.preventDefault();
  });
  document.addEventListener("click", full);

  // Hide the pointer when it isn't moving, and the full-screen hint after a few seconds.
  let idle = 0;
  const wake = () => { document.body.classList.remove("idle"); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add("idle"), 2500); };
  document.addEventListener("mousemove", wake);
  wake();
  if (document.fullscreenEnabled && !document.fullscreenElement) { $("hint").hidden = false; setTimeout(() => ($("hint").hidden = true), 6000); }
  document.addEventListener("fullscreenchange", () => { if (document.fullscreenElement) $("hint").hidden = true; });

  // Keep the screen on where the browser allows it.
  let lock = null;
  const keepAwake = () => { if ("wakeLock" in navigator && document.visibilityState === "visible" && !lock) navigator.wakeLock.request("screen").then((l) => { lock = l; l.addEventListener("release", () => (lock = null)); }).catch(() => {}); };
  document.addEventListener("visibilitychange", keepAwake);
  keepAwake();

  document.title = CAMPS[camp] + " TV | Council Camps";
  check();
  setInterval(check, CHECK_MS);
})();
