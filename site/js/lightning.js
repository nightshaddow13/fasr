"use strict";
// Shows a banner while the camp lightning alert is active. It never says that it is safe.
(function () {
  const bar = $("lightning");
  let endsAt = null, active = false, stale = false;
  function draw() {
    bar.hidden = !active;
    if (!active) return;
    const left = endsAt === null ? null : Math.max(0, Math.round((endsAt - Date.now()) / 1000));
    const clock = left ? [Math.floor(left / 3600), Math.floor((left % 3600) / 60), left % 60].map((n) => String(n).padStart(2, "0")).join(":") : "";
    $("lxClock").textContent = clock;
    $("lxText").textContent = (clock ? "Estimated time to all clear" : "Wait for the official all clear") + (stale ? " (cannot refresh right now)" : "");
  }
  async function check() {
    let data;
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
