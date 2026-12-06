"use strict";
// Trading post hours for this camp, from /api/tradingpost.
(function () {
  const DAYS = [["mon", "Monday"], ["tue", "Tuesday"], ["wed", "Wednesday"], ["thu", "Thursday"], ["fri", "Friday"], ["sat", "Saturday"], ["sun", "Sunday"]];
  const clock = (t) => { const [h, m] = t.split(":").map(Number); return (h % 12 || 12) + (m ? ":" + String(m).padStart(2, "0") : "") + (h < 12 ? " AM" : " PM"); };
  // Day and time at camp, whatever the visitor's time zone is.
  function nowAtCamp() {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
    return { day: p.weekday.slice(0, 3).toLowerCase(), time: p.hour + ":" + p.minute, date: p.year + "-" + p.month + "-" + p.day };
  }
  const dateName = (date) => new Date(date + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
  const MEETING = /roundtable|committee|meeting|training/i; // district business is not a camp event
  let events = [];
  const rangeText = (x) => (x.open ? clock(x.open) + " – " + clock(x.close) : "Closed") + (x.note ? " · " + x.note : "");

  function draw(data) {
    const box = $("tpBody");
    const now = nowAtCamp(), specials = data.special || [];
    if (!data.week && !specials.length) return box.replaceChildren(el("p", "", "Hours have not been posted yet. Ask at camp."));
    // What applies on a date: a special day wins. During a camp event the regular hours do not apply:
    // if no hours at all are posted for the event they are unknown; if any are posted, the other days are closed.
    const eventOn = (date) => events.find((e) => !MEETING.test(e.title) && e.start <= date && date <= e.end);
    function hoursFor(date, day) {
      const special = specials.find((x) => x.date === date);
      if (special) return { hours: special.open ? special : null, note: special.note };
      const event = eventOn(date);
      if (event) return specials.some((x) => x.date >= event.start && x.date <= event.end) ? { hours: null, event } : { unknown: true, event };
      return { hours: data.week ? data.week[day] : null };
    }
    const todays = hoursFor(now.date, now.day), event = eventOn(now.date);
    const open = todays.hours && todays.hours.open <= now.time && now.time < todays.hours.close;
    const status = el("p", "tp-now" + (open ? " open" : ""), todays.unknown ? "Hours for this event have not been posted. Ask at camp." : open ? "Open now, until " + clock(todays.hours.close) : "Closed right now");
    const parts = [status];
    if (event) {
      // During an event: one row per day of the event, from today on.
      const list = el("table", "tp-table tp-special");
      let date = now.date, n = 0;
      for (; date <= event.end && n < 10; n++) {
        const info = hoursFor(date, null), row = el("tr", date === now.date ? "today" : "");
        row.append(el("th", "", dateName(date)), el("td", "", info.unknown ? "Not posted" : info.hours ? rangeText(info.hours) : "Closed" + (info.note ? " · " + info.note : "")));
        list.append(row);
        date = new Date(Date.parse(date + "T12:00:00Z") + 86400000).toISOString().slice(0, 10);
      }
      parts.push(el("h4", "", event.title), list);
    } else if (data.week) {
      const table = el("table", "tp-table");
      for (const [key, name] of DAYS) {
        const d = data.week[key], row = el("tr", key === now.day ? "today" : "");
        row.append(el("th", "", name), el("td", "", d ? clock(d.open) + " – " + clock(d.close) : "Closed"));
        table.append(row);
      }
      parts.push(table);
    }
    const coming = specials.filter((x) => x.date >= now.date && !(event && x.date <= event.end)).slice(0, 8);
    if (coming.length) {
      const list = el("table", "tp-table tp-special");
      for (const x of coming) {
        const row = el("tr", "");
        row.append(el("th", "", dateName(x.date)), el("td", "", rangeText(x)));
        list.append(row);
      }
      parts.push(el("h4", "", "Special hours"), list);
    }
    if (data.note) parts.push(el("p", "", data.note));
    box.replaceChildren(...parts);
  }
  const load = () => Promise.all([fetch("/api/tradingpost?camp=" + document.body.dataset.camp).then((r) => (r.ok ? r.json() : Promise.reject())), (window.campEvents || Promise.resolve([])).catch(() => [])]).then(([data, list]) => { events = list || []; draw(data); }).catch(() => {});
  load();
  setInterval(load, 5 * 60000);
})();
