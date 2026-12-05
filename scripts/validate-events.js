"use strict";
// Checks site/data/events.json. Run: node scripts/validate-events.js
const fs = require("fs");
const path = require("path");
const file = process.argv[2] || path.join(__dirname, "..", "site", "data", "events.json");

const FIELDS = ["id", "title", "start", "end", "location", "audience", "cost", "note", "links", "councilSid", "hidden"];
const errors = [];
const isDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const isText = (s) => typeof s === "string" && s.trim() !== "";

let data;
try {
  data = JSON.parse(fs.readFileSync(file, "utf8"));
} catch (e) {
  console.error("events.json is not valid JSON (check commas and quotes): " + e.message);
  process.exit(1);
}
if (!data || !Array.isArray(data.events)) {
  console.error('events.json must look like { "events": [ ... ] }');
  process.exit(1);
}
const ids = new Set();
data.events.forEach((e, i) => {
  const at = "Event " + (i + 1) + " (" + ((e && (e.title || e.id)) || "untitled") + "): ";
  if (!e || typeof e !== "object") return errors.push(at + "must be an object.");
  Object.keys(e).filter((k) => !FIELDS.includes(k)).forEach((k) => errors.push(at + 'unknown field "' + k + '".'));
  if (!/^[a-z0-9-]+$/.test(e.id || "")) errors.push(at + "id must use lowercase letters, numbers and dashes.");
  else if (ids.has(e.id)) errors.push(at + 'id "' + e.id + '" is used twice.');
  ids.add(e.id);
  if (!isText(e.title)) errors.push(at + "title is required.");
  if (!isDate(e.start)) errors.push(at + "start must be a real date written YYYY-MM-DD.");
  if (!isDate(e.end)) errors.push(at + "end must be a real date written YYYY-MM-DD.");
  if (isDate(e.start) && isDate(e.end) && e.end < e.start) errors.push(at + "end is before start.");
  ["location", "audience", "cost", "note", "councilSid"].forEach((k) => { if (e[k] !== undefined && !isText(e[k])) errors.push(at + k + " must be text (or leave it out)."); });
  if (e.hidden !== undefined && typeof e.hidden !== "boolean") errors.push(at + "hidden must be true or false.");
  if (e.links !== undefined && !Array.isArray(e.links)) errors.push(at + "links must be a list.");
  else (e.links || []).forEach((l) => {
    if (!l || !isText(l.label) || typeof l.url !== "string" || !/^https:\/\/[^\s]+$/.test(l.url)) errors.push(at + "each link needs a label and an https:// url.");
  });
});
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log("OK: " + data.events.length + " events.");
