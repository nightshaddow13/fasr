// Developer preview dashboard: pick a camp, weather, time of day, season and temperature, and see that page live below.
// It only appears for signed-in people with the "developer" role (camp admins too), at the bottom of the home page,
// and always on /developer (which the site itself restricts to those roles). The preview settings are the same URL parameters
// anyone can use (see the README), so this is a convenience, not a gate.
(function () {
  "use strict";
  if (window.top !== window) return; // never inside its own preview frame
  const always = document.body.dataset.devpanel === "always";
  const CAMPS = [["", "Home page"], ["flamingarrow", "Flaming Arrow"], ["sandhill", "Sand Hill"], ["soule", "Soule"], ["brorein", "Brorein"]];
  const WEATHER = [["", "Real weather"], ["clear", "Sunny"], ["partly", "Partly cloudy"], ["cloudy", "Cloudy"], ["rain", "Rain"], ["storm", "Thunderstorms"], ["windy", "Windy"], ["fog", "Fog"]];
  const SEASON = [["", "Real date"], ["on", "Holidays (garland and icicles)"], ["winter", "Winter (icicles only)"], ["off", "No decorations"]];
  const DEV_ROLES = ["developer", "campadmin"];

  const el = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const k in attrs || {}) k === "text" ? (e.textContent = attrs[k]) : e.setAttribute(k, attrs[k]);
    e.append(...kids);
    return e;
  };
  const select = (id, label, options) => {
    const s = el("select", { id });
    options.forEach(([v, t]) => s.append(el("option", { value: v, text: t })));
    return el("div", { class: "dev-field" }, el("label", { for: id, text: label }), s);
  };

  function show() {
    const saved = (() => { try { return JSON.parse(localStorage.getItem("devpanel") || "{}"); } catch (e) { return {}; } })();
    const box = el("section", { class: "devpanel", "aria-labelledby": "devTitle" });
    const form = el("form", { class: "dev-grid" },
      select("devCamp", "Camp", CAMPS), select("devWx", "Weather", WEATHER),
      select("devTime", "Time", [["", "Day"], ["night", "Night"]]), select("devSeason", "Season", SEASON),
      el("div", { class: "dev-field" }, el("label", { for: "devTemp", text: "Temperature °F" }), el("input", { id: "devTemp", type: "number", min: "-20", max: "120", step: "1", placeholder: "72" })));
    const url = el("input", { id: "devUrl", type: "text", readonly: "", "aria-label": "Preview address" });
    const open = el("a", { class: "btn", target: "_blank", rel: "noopener", text: "Open in new tab" });
    const replay = el("button", { type: "button", class: "btn", text: "Replay" });
    const frame = el("iframe", { class: "dev-frame", title: "Page preview", loading: "lazy" });
    const size = el("select", { id: "devSize", "aria-label": "Preview size" });
    [["100%", "Full width"], ["1280px", "Desktop 1280"], ["820px", "Tablet 820"], ["390px", "Phone 390"]].forEach(([v, t]) => size.append(el("option", { value: v, text: t })));
    box.append(el("h2", { id: "devTitle", text: "Developer preview" }),
      el("p", { class: "small", text: "Pick a camp and the conditions to see the page as it would look. Only this preview changes; the live forecast isn't touched." }),
      form, el("div", { class: "dev-actions" }, url, size, replay, open), el("div", { class: "dev-stage" }, frame));

    const $ = (id) => box.querySelector("#" + id);
    for (const k of ["devCamp", "devWx", "devTime", "devSeason", "devTemp"]) if (saved[k] !== undefined) $(k).value = saved[k];

    function build() {
      const camp = $("devCamp").value, wx = $("devWx").value;
      const home = !camp;
      // The home page has no weather scene of its own, so only the season applies there.
      ["devWx", "devTime", "devTemp"].forEach((id) => { $(id).disabled = home; });
      $("devTime").disabled = home || !wx;
      $("devTemp").disabled = home || !wx;
      const q = new URLSearchParams();
      if ($("devSeason").value) q.set("season", $("devSeason").value);
      if (!home && wx) {
        q.set("weather", wx);
        if ($("devTime").value) q.set("time", "night");
        if ($("devTemp").value !== "") q.set("temp", $("devTemp").value);
      }
      const path = "/" + (camp ? camp + "/" : "") + (q.toString() ? "?" + q : "");
      url.value = location.origin + path;
      open.href = path;
      if (frame.getAttribute("src") !== path) frame.src = path;
      try { localStorage.setItem("devpanel", JSON.stringify(Object.fromEntries(["devCamp", "devWx", "devTime", "devSeason", "devTemp"].map((k) => [k, $(k).value])))); } catch (e) { /* private mode */ }
    }
    form.addEventListener("input", build);
    form.addEventListener("submit", (e) => e.preventDefault());
    replay.addEventListener("click", () => { frame.src = "about:blank"; setTimeout(() => { frame.src = open.getAttribute("href"); }, 30); });
    url.addEventListener("focus", () => url.select());
    size.addEventListener("input", () => { frame.style.width = size.value; });

    const spot = document.querySelector("main") || document.body;
    spot.append(box);
    build();
  }

  if (always) { show(); return; }
  fetch("/.auth/me", { credentials: "same-origin" })
    .then((r) => (r.ok ? r.json() : null))
    .then((me) => {
      const roles = (me && me.clientPrincipal && me.clientPrincipal.userRoles) || [];
      if (roles.some((r) => DEV_ROLES.includes(r))) show();
    })
    .catch(() => {});
})();
