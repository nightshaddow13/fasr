"use strict";
// Staff home: one sign-in, then a tile for each tool this account has, each with what needs attention now.
// The server still checks every request. appbar.js loads the data (window.staffTools) and builds the bottom tabs.
const asked = new URLSearchParams(location.search).get("camp");
const camp = ["fasr", "shsr", "cs", "cojb"].includes(asked) ? asked : "";
const PAGES = { fasr: "flamingarrow", shsr: "sandhill", cs: "soule", cojb: "brorein" };
const NAMES = { fasr: "Flaming Arrow", shsr: "Sand Hill", cs: "Soule", cojb: "Brorein" };
if (camp) $("back").href = "/" + PAGES[camp] + "/";
const ICONS = {
  schedule: "M7 2v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2Zm-2 8h14v10H5Zm2 2v2h2v-2Zm4 0v2h2v-2Zm4 0v2h2v-2Z",
  signup: "M15 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm0 2c-2.7 0-8 1.3-8 4v2h16v-2c0-2.7-5.3-4-8-4ZM6 10V7H4v3H1v2h3v3h2v-3h3v-2Z",
  hours: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16Zm1 3h-2v6l5 3 1-1.7-4-2.3Z",
  alert: "M3 10v4h3l5 4V6L6 10Zm13.5 2A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4ZM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6Z",
  hunt: "M5 3h14v3a5 5 0 0 1-4 4.9V13h2v2H7v-2h2v-2.1A5 5 0 0 1 5 6Zm2 2v1a3 3 0 0 0 6 0V5Zm1 13h8v3H8Z",
  slides: "M3 4h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-7v2h3v2H7v-2h3v-2H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm1 2v10h16V6Zm2 8 3-4 2 2.5 2-3 4 4.5Z",
};
const plural = (n, one, many) => n + " " + (n === 1 ? one : many || one + "s");
const short = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });

// One line on each tile about what needs doing. "attention" tiles get a badge.
function status(key, d) {
  const t = today();
  if (key === "schedule") {
    const ws = d.schedule.weekends.filter((w) => d.schedule.me.coordinate.includes(w.camp) && w.end >= t);
    const waiting = ws.reduce((n, w) => n + ["primary", "secondary"].filter((s) => w[s] && w[s].pending).length, 0);
    const soon = ws.filter((w) => w.start <= addDays(t, 30) && !w.primary).length;
    if (waiting) return { text: plural(waiting, "sign-up") + " waiting for approval", badge: waiting };
    if (soon) return { text: plural(soon, "weekend") + " in the next 30 days without a Primary", badge: soon };
    return { text: ws.length ? plural(ws.length, "weekend") + " scheduled" : "No weekends yet" };
  }
  if (key === "signup") {
    const ws = d.schedule.weekends.filter((w) => w.end >= t);
    const mine = ws.filter((w) => ["primary", "secondary"].some((s) => w[s] && w[s].mine));
    const next = mine.find((w) => ["primary", "secondary"].some((s) => w[s] && w[s].mine && !w[s].pending));
    const pending = mine.filter((w) => ["primary", "secondary"].some((s) => w[s] && w[s].mine && w[s].pending)).length;
    const open = ws.filter((w) => w.canSignUp && (!w.primary || !w.secondary)).length;
    if (next) return { text: "Your next shift: " + short(next.start) + (pending ? " · " + pending + " waiting" : "") };
    if (pending) return { text: plural(pending, "sign-up") + " waiting for approval" };
    return { text: open ? plural(open, "weekend") + " open to sign up" : "No open weekends right now" };
  }
  if (key === "hours") {
    const rows = d.hours.hours || [];
    const posted = rows.reduce((n, r) => n + (r.special || []).filter((x) => x.date >= t).length, 0);
    return posted ? { text: plural(posted, "upcoming day") + " posted" } : { text: "No upcoming hours posted", badge: "!" };
  }
  if (key === "alert") {
    const live = (d.alerts.alerts || []).filter((a) => Date.parse(a.expires) > Date.now()).length;
    return live ? { text: plural(live, "alert") + " showing now", badge: live, warn: true } : { text: "No alerts showing" + (d.alerts.subscribers ? " · " + plural(d.alerts.subscribers, "phone") + " following" : "") };
  }
  if (key === "hunt") {
    const ps = d.hunt.camps.flatMap((c) => c.players);
    const mark = ps.reduce((n, p) => n + p.score.unmarked, 0);
    if (mark) return { text: plural(mark, "answer") + " to mark · " + plural(ps.length, "player"), badge: mark };
    return { text: ps.length ? plural(ps.length, "player") + " · all marked" : "No players yet" };
  }
  if (key === "slides") {
    const t = today();
    const on = d.slides.camps.reduce((n, c) => n + c.slides.filter((x) => (!x.start || x.start <= t) && (!x.end || x.end >= t)).length, 0);
    return { text: on ? plural(on, "picture") + " showing on the TV" : "No pictures showing on the TV" };
  }
  return { text: "" };
}

const TILES = {
  schedule: ["Campmaster schedule", "Units at camp, weekends, approvals", "/coordinator.html"],
  signup: ["Campmaster sign-up", "Sign up for a weekend", "/campmaster.html"],
  hours: ["Trading post hours", "Hours shown on the camp page", "/tradingpost.html"],
  alert: ["Send an alert", "Camp page notice and phone alerts", "/sendalert.html"],
  hunt: ["Scavenger hunt", "Scorecard, questions and answers", "/huntmaster.html"],
  slides: ["TV slideshow", "Pictures and timing for the camp TV", "/slideshow.html"],
};
const ROLE_NAMES = { campadmin: "Camp admin", campmaster: "Campmaster", tradingpost: "Trading post", coordinator: "Coordinator", huntmaster: "Hunt manager", slideshow: "Slideshow", developer: "Developer" };

window.staffTools().then((d) => {
  const name = d.user || "";
  $("who").textContent = name ? name : "Signed in";
  $("avatar").textContent = name ? name[0].toUpperCase() : "?";
  const chips = [...new Set(d.roles.filter((r) => !["anonymous", "authenticated"].includes(r)).map((r) => {
    const [base, c] = r.split("_");
    return (ROLE_NAMES[base] || base) + (c ? " · " + (NAMES[c] || c) : "");
  }))];
  $("roles").replaceChildren(...chips.map((c) => el("span", "chip", c)));
  if (!d.tools.length) {
    $("tools-title").hidden = true;
    $("loadMsg").textContent = "Your account does not have any staff tools yet. Ask the site admin for an invitation.";
    return;
  }
  const query = camp ? "?camp=" + camp : "";
  $("tools").replaceChildren(...d.tools.map((key) => {
    const [title, sub, href] = TILES[key];
    const s = status(key, d);
    const a = Object.assign(el("a", "tile tile-" + key + (s.warn ? " warn" : "")), { href: href + query });
    a.innerHTML = '<span class="tile-icon"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="' + ICONS[key] + '"/></svg></span>';
    const body = el("span", "tile-body");
    body.append(el("span", "tile-title", title), el("span", "tile-status", s.text), el("span", "tile-sub", sub));
    a.append(body);
    if (s.badge) a.append(el("span", "tile-badge", String(s.badge)));
    a.append(el("span", "tile-go", "›"));
    return a;
  }));
});
