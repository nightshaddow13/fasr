"use strict";
const $ = (id) => document.getElementById(id);
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
// Today's date (YYYY-MM-DD) at camp, whatever the visitor's time zone is.
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const fmt = (iso, o) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", Object.assign({ timeZone: "UTC" }, o));
const nice = (iso) => fmt(iso, { month: "short", day: "numeric", year: "numeric" });
// "8635550101" -> "(863) 555-0101", also for partly typed numbers.
function formatPhone(value) {
  let d = value.replace(/\D/g, "");
  if (d[0] === "1") d = d.slice(1); // US area codes never start with 1
  d = d.slice(0, 10);
  if (!d) return "";
  if (d.length <= 3) return "(" + d;
  if (d.length <= 6) return "(" + d.slice(0, 3) + ") " + d.slice(3);
  return "(" + d.slice(0, 3) + ") " + d.slice(3, 6) + "-" + d.slice(6);
}
function telLink(phone) {
  const a = el("a", "phone", phone), d = phone.replace(/\D/g, "");
  a.href = "tel:" + (d.length === 10 ? "+1" + d : d);
  return a;
}
