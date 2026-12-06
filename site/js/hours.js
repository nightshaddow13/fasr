"use strict";
// Trading post hours for this camp, from /api/tradingpost. Hours are posted per date; there are no weekly hours.
(function () {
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
  const addDay = (date) => new Date(Date.parse(date + "T12:00:00Z") + 86400000).toISOString().slice(0, 10);

  // There are no weekly hours: the trading post is open on posted dates only.
  function draw(data) {
    const box = $("tpBody");
    const now = nowAtCamp(), specials = data.special || [];
    const eventOn = (date) => events.find((e) => !MEETING.test(e.title) && e.start <= date && date <= e.end);
    // A posted date shows its hours. During a camp event, if nothing at all is posted for it the hours are unknown;
    // if any day of it is posted, the other days are closed. A date outside an event with nothing posted is unknown.
    function hoursFor(date) {
      const posted = specials.find((x) => x.date === date);
      if (posted) return { hours: posted.open ? posted : null, note: posted.note };
      const event = eventOn(date);
      if (event && specials.some((x) => x.date >= event.start && x.date <= event.end)) return { hours: null };
      return { unknown: true };
    }
    const event = eventOn(now.date), today = hoursFor(now.date);
    const open = !!today.hours && today.hours.open <= now.time && now.time < today.hours.close;
    const text = today.unknown ? (event ? "Hours for this event have not been posted. Ask at camp." : "Hours for today have not been posted. Ask at camp.") : open ? "Open now, until " + clock(today.hours.close) : "Closed right now";
    const parts = [el("p", "tp-now" + (open ? " open" : ""), text)];
    const rows = (dates) => {
      const table = el("table", "tp-table tp-special");
      for (const date of dates) {
        const info = hoursFor(date), row = el("tr", date === now.date ? "today" : "");
        row.append(el("th", "", dateName(date)), el("td", "", info.unknown ? "Not posted" : info.hours ? rangeText(info.hours) : "Closed" + (info.note ? " · " + info.note : "")));
        table.append(row);
      }
      return table;
    };
    let shown = [];
    if (event) {
      for (let d = now.date; d <= event.end && shown.length < 10; d = addDay(d)) shown.push(d);
      parts.push(el("h4", "", event.title), rows(shown));
    }
    const coming = specials.map((x) => x.date).filter((d) => d >= now.date && !shown.includes(d)).slice(0, 8);
    if (coming.length) parts.push(el("h4", "", event ? "Other days" : "Hours"), rows(coming));
    if (!event && !coming.length && today.unknown) parts.push(el("p", "", "No hours are posted right now."));
    if (data.note) parts.push(el("p", "", data.note));
    box.replaceChildren(...parts);
  }
  let last = null;
  const load = () => Promise.all([fetch("/api/tradingpost?camp=" + document.body.dataset.camp, { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject())), (window.campEvents || Promise.resolve([])).catch(() => [])]).then(([data, list]) => { events = list || []; last = data; draw(data); }).catch(() => {});
  load();
  // Keep "open now" honest without a reload: redraw from the last data every 30 seconds (the clock moves on), fetch fresh hours
  // every 2 minutes, and again whenever the page comes back to the front (a phone waking up, switching tabs).
  setInterval(() => { if (last && !document.hidden) draw(last); }, 30000);
  setInterval(load, 2 * 60000);
  const again = () => { if (!document.hidden) load(); };
  document.addEventListener("visibilitychange", again);
  addEventListener("pageshow", again);
  addEventListener("focus", again);
})();
