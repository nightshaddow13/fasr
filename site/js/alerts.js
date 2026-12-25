"use strict";
// Staff alerts for this camp (or for every camp, on the home page). They end by themselves.
(function () {
  const box = $("alerts");
  const camp = document.body.dataset.camp === "council" ? "all" : document.body.dataset.camp;
  const at = (iso) => new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" });
  // &notice=info|warning&noticeText=... previews a staff notice (marked "Preview") without posting one.
  const q = new URLSearchParams(location.search), level = q.get("notice");
  const sample = level === "info" || level === "warning"
    ? { level, camp, message: (q.get("noticeText") || "This is a test notice.").slice(0, 240), created: new Date().toISOString(), preview: true } : null;
  let last = [];
  function draw(list) {
    last = list;
    // The automatic "thunderstorms in the forecast" notice is the same storm as the thunderstorm banner, which has the
    // times and chance: leave it out while the forecast is loaded. It shows if the forecast can't load.
    if (document.body.dataset.stormBanner) list = list.filter((a) => a.kind !== "forecast");
    if (sample) list = [sample, ...list];
    box.replaceChildren(...list.map((a) => {
      const row = el("div", "alert" + (a.level === "warning" ? " warning" : ""));
      row.setAttribute("role", a.level === "warning" ? "alert" : "status");
      row.append(el("strong", "", a.message), el("small", "", (a.preview ? "Preview · " : "") + (a.camp === "all" && camp !== "all" ? "All camps · " : "") + "Posted " + at(a.created)));
      return row;
    }));
  }
  // A failed refresh keeps what is showing: an alert should not vanish because of a bad signal.
  const load = () => fetch("/api/alerts?camp=" + camp, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => draw(d.alerts)).catch(() => {});
  if (sample) draw([]);
  document.addEventListener("stormbanner", () => draw(last));
  load();
  setInterval(load, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
})();
