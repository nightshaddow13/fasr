"use strict";
// Staff alerts for this camp (or for every camp, on the home page). They end by themselves.
(function () {
  const box = $("alerts");
  const camp = document.body.dataset.camp === "council" ? "all" : document.body.dataset.camp;
  const at = (iso) => new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" });
  function draw(list) {
    box.replaceChildren(...list.map((a) => {
      const row = el("div", "alert" + (a.level === "warning" ? " warning" : ""));
      row.setAttribute("role", a.level === "warning" ? "alert" : "status");
      row.append(el("strong", "", a.message), el("small", "", (a.camp === "all" && camp !== "all" ? "All camps · " : "") + "Posted " + at(a.created)));
      return row;
    }));
  }
  // A failed refresh keeps what is showing: an alert should not vanish because of a bad signal.
  const load = () => fetch("/api/alerts?camp=" + camp, { cache: "no-cache" }).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => draw(d.alerts)).catch(() => {});
  load();
  setInterval(load, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
})();
