"use strict";
// Trading post hours for this camp, from /api/tradingpost.
(function () {
  const DAYS = [["mon", "Monday"], ["tue", "Tuesday"], ["wed", "Wednesday"], ["thu", "Thursday"], ["fri", "Friday"], ["sat", "Saturday"], ["sun", "Sunday"]];
  const clock = (t) => { const [h, m] = t.split(":").map(Number); return (h % 12 || 12) + (m ? ":" + String(m).padStart(2, "0") : "") + (h < 12 ? " AM" : " PM"); };
  // Day and time at camp, whatever the visitor's time zone is.
  function nowAtCamp() {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
    return { day: p.weekday.slice(0, 3).toLowerCase(), time: p.hour + ":" + p.minute };
  }
  function draw(data) {
    const box = $("tpBody");
    if (!data.week) return box.replaceChildren(el("p", "", "Hours have not been posted yet. Ask at camp."));
    const now = nowAtCamp(), today = data.week[now.day];
    const status = el("p", "tp-now", today && today.open <= now.time && now.time < today.close ? "Open now, until " + clock(today.close) : "Closed right now");
    if (status.textContent.startsWith("Open")) status.classList.add("open");
    const table = el("table", "tp-table");
    for (const [key, name] of DAYS) {
      const d = data.week[key], row = el("tr", key === now.day ? "today" : "");
      row.append(el("th", "", name), el("td", "", d ? clock(d.open) + " – " + clock(d.close) : "Closed"));
      table.append(row);
    }
    box.replaceChildren(status, table, ...(data.note ? [el("p", "", data.note)] : []));
  }
  const load = () => fetch("/api/tradingpost?camp=" + document.body.dataset.camp).then((r) => (r.ok ? r.json() : Promise.reject())).then(draw).catch(() => {});
  load();
  setInterval(load, 5 * 60000);
})();
