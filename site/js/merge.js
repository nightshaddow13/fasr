"use strict";
// Combines events.json (manual), the Heartland feed and the council feed.
// Same event = same councilSid, same id, or same dates and matching title.
//   Dates:          council, then events.json, then Heartland
//   Other details:  events.json, then Heartland, then council
//   "hidden": true in events.json removes the event.
(function (root) {
  const plain = (s) => (s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  function same(a, b) {
    if (a.councilSid && b.councilSid) return a.councilSid === b.councilSid;
    if (a.id === b.id) return true;
    const x = plain(a.title), y = plain(b.title);
    return a.start === b.start && a.end === b.end && !!x && !!y && (x.includes(y) || y.includes(x));
  }
  function mergeEvents(manual, heartland, council) {
    const groups = [];
    [["manual", manual], ["heartland", heartland], ["council", council]].forEach(([source, list]) => {
      (list || []).forEach((event) => {
        const group = groups.find((g) => !g[source] && Object.values(g).some((other) => same(other, event)));
        if (group) group[source] = event;
        else groups.push({ [source]: event });
      });
    });
    return groups
      .map(({ manual: m, heartland: h, council: c }) => {
        const out = Object.assign({}, c, h, m);
        const dated = c || m || h;
        out.start = dated.start;
        out.end = dated.end;
        if (h && h.status === "cancelled") out.title = "Cancelled: " + out.title;
        if (h && h.status === "soon" && !(out.links || []).length && !out.note) out.note = "Registration opens soon.";
        return out;
      })
      .filter((e) => !e.hidden);
  }
  root.mergeEvents = mergeEvents;
  if (typeof module !== "undefined") module.exports = { mergeEvents };
})(typeof window !== "undefined" ? window : globalThis);
