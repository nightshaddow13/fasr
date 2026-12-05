"use strict";
const $ = (id) => document.getElementById(id);
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
// Today's date (YYYY-MM-DD) at camp, whatever the visitor's time zone is.
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const fmt = (iso, o) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", Object.assign({ timeZone: "UTC" }, o));
const nice = (iso) => fmt(iso, { month: "short", day: "numeric", year: "numeric" });
function telLink(phone) {
  const a = el("a", "phone", phone), d = phone.replace(/\D/g, "");
  a.href = "tel:" + (d.length === 10 ? "+1" + d : d);
  return a;
}
