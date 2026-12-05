"use strict";
// Camp events from the council calendar, plus Flaming Arrow events from the Heartland District site.
// Only the fields listed here are passed on. The council feed also holds contact names, phones and emails.
const CAMPS = require("./camps");
const COUNCIL = "https://scoutcal.com/18765.json";
const HEARTLAND = "https://heartland.goss.quest/data/events.json";
const MINUTES = 15;

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const text = (s) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "");
const compact = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v && (!Array.isArray(v) || v.length)));
const isHttps = (u) => typeof u === "string" && /^https:\/\/[^\s]+$/.test(u);

function withoutSession(url) {
  try {
    const u = new URL(url);
    u.searchParams.delete("gsessionid");
    return u.href;
  } catch (e) {
    return "";
  }
}

function fromCouncil(data, camp = "fasr") {
  if (!Array.isArray(data)) throw new Error("Unexpected council feed");
  const day = (s) => String(s || "").replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3");
  return data
    .filter((e) => CAMPS[camp].match.test(e.LOCATION_NAME || ""))
    .map((e) => {
      const url = withoutSession(String(e.URL || ""));
      return compact({
        id: "council-" + e.SID,
        councilSid: String(e.SID),
        title: text(e.EVENT_TITLE) || text(e.TITLE),
        start: day(e.SDATE_FMT),
        end: day(e.EDATE_FMT),
        links: isHttps(url) ? [{ label: "Details & register", url }] : [],
      });
    })
    .filter((e) => e.title && isDate(e.start) && isDate(e.end));
}

function fromHeartland(data) {
  if (!data || !Array.isArray(data.events)) throw new Error("Unexpected Heartland feed");
  return data.events
    .filter((e) => e && e.venue === "fasr")
    .map((e) =>
      compact({
        id: text(e.id),
        councilSid: text(e.councilSid),
        title: text(e.title),
        start: e.start,
        end: e.end,
        audience: text(e.audience),
        cost: text(e.cost),
        note: text(e.note),
        status: text(e.status),
        links: (Array.isArray(e.links) ? e.links : []).filter((l) => l && text(l.label) && isHttps(l.url)).map((l) => ({ label: text(l.label), url: l.url })),
      })
    )
    .filter((e) => e.id && e.title && isDate(e.start) && isDate(e.end));
}

// Cached per source. If a source fails, its last good answer is kept.
function createFeeds(fetcher = fetch, now = Date.now) {
  const sources = { council: [COUNCIL, (data) => Object.fromEntries(Object.keys(CAMPS).map((id) => [id, fromCouncil(data, id)]))], heartland: [HEARTLAND, fromHeartland] };
  const cache = {};
  async function load(name) {
    const [url, read] = sources[name];
    const c = cache[name] || (cache[name] = { at: -Infinity, events: null, ok: false });
    if (now() - c.at < MINUTES * 60000) return c;
    try {
      const r = await fetcher(url, { signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      Object.assign(c, { events: read(await r.json()), ok: true });
    } catch (e) {
      c.ok = false;
    }
    c.at = now();
    return c;
  }
  return async function (camp = "fasr") {
    const [council, heartland] = await Promise.all([load("council"), load("heartland")]);
    return {
      council: (council.events && council.events[camp]) || [],
      heartland: camp === "fasr" ? heartland.events || [] : [], ok: { council: council.ok, heartland: heartland.ok } };
  };
}

module.exports = { createFeeds, fromCouncil, fromHeartland };
