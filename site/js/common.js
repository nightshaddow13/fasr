"use strict";
const $ = (id) => document.getElementById(id);
// Beta: ?beta=true turns on features still being tried out, and keeps them on for every page after
// (saved on this device). ?beta=false or the "Leave beta" button turns it off. Anything marked
// data-beta is hidden unless beta is on; pages that are beta-only add data-beta-page to <body>.
const beta = (() => {
  const asked = new URLSearchParams(location.search).get("beta");
  let on = false, stored = true;
  try {
    if (asked === "true" || asked === "1") localStorage.setItem("beta", "on");
    if (asked === "false" || asked === "0") localStorage.removeItem("beta");
    on = localStorage.getItem("beta") === "on";
  } catch (e) { stored = false; on = asked === "true" || asked === "1"; }
  document.documentElement.classList.toggle("beta", on);
  const ready = (fn) => (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", fn) : fn());
  if (on) ready(() => {
    // Storage blocked (some private modes): carry the flag on links instead so it lasts the visit.
    if (!stored) document.querySelectorAll("a[href]").forEach((a) => {
      const u = new URL(a.href, location.href);
      if (u.origin === location.origin && !u.pathname.startsWith("/.auth") && !u.pathname.startsWith("/api")) { u.searchParams.set("beta", "true"); a.href = u.pathname + u.search + u.hash; }
    });
    const bar = document.createElement("div");
    bar.className = "beta-bar";
    bar.innerHTML = '<span><b>Beta</b> New features on test<span class="long">: you\'re seeing them before they go live. Tell us what you think</span>.</span>';
    const off = document.createElement("button");
    off.type = "button"; off.textContent = "Leave beta";
    off.onclick = () => { try { localStorage.removeItem("beta"); } catch (e) { /* ignore */ } const u = new URL(location.href); u.searchParams.delete("beta"); location.href = document.body.hasAttribute("data-beta-page") ? "/" : u.pathname + u.search + u.hash; };
    bar.append(off);
    document.body.prepend(bar);
  });
  else if (document.body && document.body.hasAttribute("data-beta-page")) ready(() => document.body.classList.add("beta-locked"));
  return on;
})();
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
