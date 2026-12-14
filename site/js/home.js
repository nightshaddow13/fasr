"use strict";
const WINDOW_DAYS = 30;
const CAMP_ID = document.body.dataset.camp;
const CAMP = document.body.dataset.name;
const RANGER = { name: document.body.dataset.ranger, phone: document.body.dataset.rangerPhone };

/* ---------- Campmasters ---------- */
function drawCampmasters(list) {
  const cards = list.map((c) => {
    const card = el("div", "torn cm");
    // Campmasters signed up for this weekend say whether they're the Primary or Secondary.
    const role = c.role === "primary" ? "Primary campmaster · " : c.role === "secondary" ? "Secondary campmaster · " : "";
    card.append(el("div", "name", c.name), telLink(c.phone), el("div", "small", role + (role ? "Through " : "Listed through ") + nice(c.expires)));
    return card;
  });
  if (!cards.length) {
    const card = el("div", "torn cm");
    card.append(el("div", "name", "No campmaster listed right now"), el("div", "small", "Call the camp ranger, " + RANGER.name), telLink(RANGER.phone));
    cards.push(card);
  }
  $("cmList").replaceChildren(...cards);
}
fetch("/api/campmasters?camp=" + CAMP_ID, { cache: "no-store" })
  .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then((d) => drawCampmasters(d.campmasters))
  .catch(() => drawCampmasters([]));

/* ---------- Events: council feed; Flaming Arrow adds Heartland and site/data/events.json ---------- */
function range(a, b) {
  if (a === b) return nice(a);
  if (a.slice(0, 7) === b.slice(0, 7)) return fmt(a, { month: "short", day: "numeric" }) + "–" + Number(b.slice(8)) + ", " + a.slice(0, 4);
  return nice(a) + " – " + nice(b);
}
function eventCard(e) {
  const c = el("article", "torn");
  c.append(el("div", "date", range(e.start, e.end)), el("h3", "", e.title), el("div", "small", e.location || CAMP));
  if (e.audience) c.append(el("div", "small", "For " + e.audience));
  if (e.cost) c.append(el("div", "small", e.cost));
  c.append(el("p", "", e.note || ""));
  const actions = el("div", "actions");
  (e.links || []).forEach((link, i) => {
    const a = el("a", i ? "btn ghost" : "btn", link.label);
    a.href = link.url; a.target = "_blank"; a.rel = "noopener";
    actions.append(a);
  });
  c.append(actions);
  return c;
}
let laterCount = 0, open = false;
function drawMore() {
  $("more").hidden = !laterCount;
  $("more").textContent = open ? "See less" : "See more (" + laterCount + " later " + (laterCount === 1 ? "event" : "events") + ")";
  $("more").setAttribute("aria-expanded", open);
  $("evLater").hidden = !open;
}
function drawEvents(events) {
  const now = today(), cut = addDays(now, WINDOW_DAYS);
  const upcoming = events.filter((e) => e.end >= now).sort((a, b) => a.start.localeCompare(b.start));
  const soon = upcoming.filter((e) => e.start <= cut), later = upcoming.filter((e) => e.start > cut);
  $("range").textContent = "Next " + WINDOW_DAYS + " days: " + nice(now) + " to " + nice(cut);
  $("evSoon").replaceChildren(...soon.map(eventCard));
  if (!soon.length) $("evSoon").append(el("p", "", "Nothing in the next " + WINDOW_DAYS + " days."));
  $("evLater").replaceChildren(...later.map(eventCard));
  laterCount = later.length;
  drawMore();
}
$("more").hidden = true;
$("more").onclick = () => { open = !open; drawMore(); };
const getJson = (url) => fetch(url, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
// If the feeds cannot be reached, Flaming Arrow still shows events.json.
const manual = CAMP_ID === "fasr" ? getJson("/data/events.json").catch(() => null) : Promise.resolve(null);
window.campEvents = Promise.all([manual, getJson("/api/events?camp=" + CAMP_ID).catch(() => null)]).then(([file, feeds]) => {
  if (!file && (!feeds || (!feeds.ok.council && !feeds.council.length))) {
    $("range").textContent = "Events could not be loaded. Please use the council calendar linked below.";
    return [];
  }
  const events = mergeEvents(file && file.events, feeds && feeds.heartland, feeds && feeds.council);
  drawEvents(events);
  return events;
});
