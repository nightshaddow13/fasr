"use strict";
// Reads the 247scouting (Black Pug Camp Reservation) "Ranger - Attending" report, exported as CSV, into units.
// The file is two columns of label/value rows, one block per reservation, under section rows ("In-Council,"):
//   Unit/Group:, Lakeview Pack 101 B   (with 30 youth / 30 adult estimated attending)
//   Reservation:, 9AA01
//   Start Date:, 2027-01-15      Arrival Time: Fri Jan 15 04:00 PM      Departure Time: Sun Jan 17 12:00 PM
//   End Date:, 2027-01-16                 (the last night; the departure time, when given, is the day they leave)
//   Onsite Leader:, "Name, 8635550100, email"     Second Leader:, same, or just a name, or empty
//   Res Comment:, ...     Reserved Items:, one item per line ("Fri Jan 15 - Sat Jan 16 Hopi", "Sat Mar 20 Canoe (9:00 AM) reserved 15")
//   Office Comment:, ...  (and on some, Balance Due:, which is left out)
// Returns { reservations: [...], skipped: [{ reservation, name, section, reason }], sections: { name: count } }.

// Sections that become units; the rest (Council Event, Unknown) are skipped with a reason.
const IMPORTED = ["In-Council", "Out of Council", "Non-BSA"];
const UNIT_TYPES = ["Troop", "Pack", "Crew", "Ship", "Post"];

// Report names for Flaming Arrow campsites, buildings and program areas, to the site's own lists.
const CAMPSITES = {
  "arapaho": "Arapaho", "blackfoot": "Blackfoot", "cheyenne": "Cheyenne", "dakota": "Dakota", "fox": "Fox", "gosuite": "Gossuite",
  "gossuite": "Gossuite", "hopi": "Hopi", "baden powell": "Baden Powell", "beard": "Beard", "seton": "Seton", "west": "West",
  "outpost 14": "Outpost Camp (#14)", "livingston": "Livingston", "tad stoler": "Tad Stoler", "erie: scout craft hammock camping": "Erie Hammock Camping",
};
const PROGRAMS = [
  [/^archery range/, "archery"], [/^rifle range/, "rifle"], [/^shotgun range/, "shotgun"], [/^cub (target range|scout shooting)/, "cub"],
  [/^climbing \/ rappelling/, "climbing"], [/^low c\.?o\.?p\.?e\.?/, "lowcope"], [/^high c\.?o\.?p\.?e\.?/, "highcope"],
  [/^(canoe|kayak|sailing)\b/, "boating"], [/^swimming area/, "swimming"], [/^fishing/, "fishing"], [/^water ?ski/, "waterski"],
];
const BUILDINGS = [
  [/^wood hall plus kitchen|^kitchen use add-on/, "woodkitchen"], [/^wood hall/, "wood"], [/^saunders hall/, "saunders"],
  [/^staff city/, "staffcity"], [/^lakeside/, "lakeside"], [/^first aid/, "firstaid"], [/^ecology/, "ecology"], [/^jenkins/, "jenkins"],
];
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

// RFC 4180 CSV: quoted fields can hold commas, quotes ("") and line breaks.
function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const clean = (s) => String(s || "").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").replace(/[ \t]+/g, " ").trim();

// "Fri Jan 15" (no year) -> YYYY-MM-DD, taking the year from a nearby date and rolling over the new year.
function dayNear(text, nearIso) {
  const m = /\b([A-Za-z]{3}) (\d{1,2})\b/.exec(text || "");
  if (!m || !MONTHS[m[1].toLowerCase()] || !nearIso) return "";
  const month = MONTHS[m[1].toLowerCase()], day = Number(m[2]);
  let year = Number(nearIso.slice(0, 4));
  const nearMonth = Number(nearIso.slice(5, 7));
  if (month < nearMonth - 6) year++;
  else if (month > nearMonth + 6) year--;
  return year + "-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");
}
const time = (s) => { const m = /(\d{1,2}:\d{2} [AP]M)/.exec(s || ""); return m && m[1] !== "12:00 AM" ? m[1].replace(/^0/, "") : ""; }; // 12:00 AM is the report's placeholder

// "Name, 8635550100, email" -> { name, phone, email }. Any part may be missing.
function person(s) {
  const parts = clean(s).split(",").map((x) => x.trim()).filter(Boolean);
  const out = { name: "", phone: "", email: "" };
  for (const p of parts) {
    if (!out.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p)) out.email = p.toLowerCase();
    else if (!out.phone && p.replace(/\D/g, "").length >= 10 && /^[\d\s().+-]+$/.test(p)) out.phone = p.replace(/\D/g, "").slice(-10);
    else if (!out.name) out.name = p;
  }
  return out;
}

// The unit line: what the group is called, and who it is.
//   In-Council:     "Lakeview Pack 101 B"              -> Pack 101, district Lakeview, gender B
//   Out of Council: "Pack 505 F of Sunshine Council"
//   Non-BSA:        "Church Group: Example Youth Fellowship", "Other: Example Service Unit (Example Girl Scouts)"
function unitLine(raw) {
  const s = clean(raw);
  const m = /^(.*?)\s*\(with (\d+) youth \/ (\d+) adult/i.exec(s);
  const head = clean(m ? m[1] : s.replace(/\(with.*$/i, "")), youth = m ? Number(m[2]) : 0, adults = m ? Number(m[3]) : 0;
  const bsa = new RegExp("^(?:(.*?)\\s+)?(" + UNIT_TYPES.join("|") + ")\\s+([0-9A-Za-z-]{1,10})(?:\\s+([A-Z]))?(?:\\s+of\\s+(.+))?$").exec(head);
  if (bsa) return { type: bsa[2], number: bsa[3], gender: bsa[4] || "", district: clean(bsa[1]), council: clean(bsa[5]), name: "", kind: "", youth, adults };
  const g = /^([^:]{1,40}):\s*(.+)$/.exec(head);
  return { type: "Group", number: "", gender: "", district: "", council: "", name: clean(g ? g[2] : head).slice(0, 80), kind: g ? clean(g[1]) : "", youth, adults };
}

// One reserved item line -> where it goes on the unit.
function item(line) {
  const s = clean(line);
  // Leading day or day range: "Fri Jan 15 - Sat Jan 16 " or "Sat Mar 20 ".
  const what = s.replace(/^[A-Za-z]{3} [A-Za-z]{3} \d{1,2}( - [A-Za-z]{3} [A-Za-z]{3} \d{1,2})? /, "");
  const name = what.replace(/\s*\(\d{1,2}:\d{2} [AP]M\)/, "").replace(/\s*reserved \d+$/, "").trim();
  const key = name.toLowerCase();
  if (CAMPSITES[key]) return { campsite: CAMPSITES[key], text: s };
  for (const [re, id] of PROGRAMS) if (re.test(key)) return { program: id, text: s };
  for (const [re, id] of BUILDINGS) if (re.test(key)) return { building: id, text: s };
  return { other: name, text: s };
}

// "2026-09-17: (Office, Staff) Bring tables" -> "Bring tables" (the office's date/initials stamp isn't useful).
const comment = (s) => clean(s).replace(/^\d{4}-\d{2}-\d{2}: \([^)]*\)\s*/, "");

function parseReport(text) {
  if (typeof text !== "string" || !text.trim()) return { error: "That file is empty." };
  if (text.length > 2000000) return { error: "That file is too big for one import. Export a shorter date range." };
  const rows = parseCsv(text.replace(/^\uFEFF/, ""));
  if (!rows.some((r) => clean(r[0]) === "Unit/Group:")) return { error: "That doesn't look like the Ranger - Attending report. Export it as CSV from 247scouting (see the steps)." };
  const blocks = [];
  let section = "", cur = null;
  for (const r of rows) {
    const label = clean(r[0]), value = r.slice(1).join(",");
    if (!label) continue;
    if (!label.endsWith(":")) { if (!clean(value)) section = label.replace(/,$/, ""); continue; } // section row, or the trailing "--"
    if (label === "Unit/Group:") { cur = { section, fields: {} }; blocks.push(cur); }
    if (cur) cur.fields[label.slice(0, -1)] = value;
  }
  const reservations = [], skipped = [], sections = {}, seen = new Map();
  for (const b of blocks) {
    const f = b.fields, code = clean(f["Reservation"]).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
    const unit = unitLine(f["Unit/Group"]);
    const label = unit.type === "Group" ? unit.name || "(no name)" : unit.type + " " + unit.number;
    sections[b.section || "Unknown"] = (sections[b.section || "Unknown"] || 0) + 1;
    if (!IMPORTED.includes(b.section)) { skipped.push({ reservation: code, name: label, section: b.section || "Unknown", reason: b.section === "Council Event" ? "Council events come from the calendar" : "Not a unit or group" }); continue; }
    if (!code) { skipped.push({ reservation: "", name: label, section: b.section, reason: "No reservation number" }); continue; }
    if (unit.type === "Group" && !unit.name) { skipped.push({ reservation: code, name: label, section: b.section, reason: "No group name" }); continue; }
    const startLine = clean(f["Start Date"]), arrive = (/^(\d{4}-\d{2}-\d{2})/.exec(startLine) || [])[1] || "";
    const lastNight = (/^(\d{4}-\d{2}-\d{2})/.exec(clean(f["End Date"])) || [])[1] || arrive;
    if (!arrive) { skipped.push({ reservation: code, name: label, section: b.section, reason: "No start date" }); continue; }
    const arrival = /Arrival Time: (.+?)(?=\s+Departure Time:|$)/.exec(startLine), departure = /Departure Time: (.+)$/.exec(startLine);
    let depart = departure ? dayNear(departure[1], arrive) : "";
    if (!depart || depart < arrive) depart = lastNight >= arrive ? lastNight : arrive;
    const leader = person(f["Onsite Leader"]), second = person(f["Second Leader"]);
    const sameAsFirst = second.name && leader.name && second.name.toLowerCase() === leader.name.toLowerCase() && (!second.phone || second.phone === leader.phone);
    const sites = [], programs = {}, buildings = [], other = [];
    for (const line of String(f["Reserved Items"] || "").split(/\r?\n/).map(clean).filter(Boolean)) {
      const it = item(line);
      if (it.campsite && !sites.includes(it.campsite)) sites.push(it.campsite);
      if (it.program) programs[it.program] = { youth: 0, adult: 0 };
      if (it.building && !buildings.includes(it.building)) buildings.push(it.building);
      if (it.other && !other.includes(it.other)) other.push(it.other);
    }
    const r = {
      reservation: code, section: b.section, ...unit, arrive, depart,
      arriveTime: arrival ? time(arrival[1]) : "", departTime: departure ? time(departure[1]) : "",
      campsite: sites.join(", "), leader: leader.name || "Leader not listed", phone: leader.phone, email: leader.email,
      leader2: sameAsFirst ? "" : second.name, phone2: sameAsFirst ? "" : second.phone, email2: sameAsFirst ? "" : second.email,
      programs, buildings, reserved: other.slice(0, 40), notes: comment(f["Res Comment"]).slice(0, 500),
    };
    // The same reservation twice in one file: the later block wins.
    if (seen.has(code)) reservations[seen.get(code)] = r;
    else { seen.set(code, reservations.length); reservations.push(r); }
  }
  return { reservations, skipped, sections };
}

module.exports = { parseReport, parseCsv, unitLine, person, item, dayNear, IMPORTED };
