// Developer preview dashboard: pick a camp, weather, time of day, season and temperature, and open that page in a new tab.
// (The site forbids being shown in a frame, its own pages included, so the preview always opens in its own tab.)
// It only appears for signed-in people with the "developer" role (camp admins too), at the bottom of the home page,
// and always on /developer (which the site itself restricts to those roles). The preview settings are the same URL parameters
// anyone can use (see the README), so this is a convenience, not a gate.
(function () {
  "use strict";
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
      el("div", { class: "dev-field" }, el("label", { for: "devTemp", text: "Temperature °F" }), el("input", { id: "devTemp", type: "number", min: "-20", max: "120", step: "1", placeholder: "72" })),
      el("div", { class: "dev-field" }, el("label", { for: "devLx", text: "Lightning strikes" }), el("input", { id: "devLx", type: "checkbox" })));
    const url = el("input", { id: "devUrl", type: "text", readonly: "", "aria-label": "Preview address" });
    const open = el("a", { class: "btn", target: "_blank", rel: "noopener", text: "Preview in a new tab" });
    box.append(el("h2", { id: "devTitle", text: "Developer preview" }),
      el("p", { class: "small", text: "Pick a camp and the conditions, then open the preview. Only that tab changes; the live forecast isn't touched." }),
      form, el("div", { class: "dev-actions" }, url, open));

    const $ = (id) => box.querySelector("#" + id);
    for (const k of ["devCamp", "devWx", "devTime", "devSeason", "devTemp"]) if (saved[k] !== undefined) $(k).value = saved[k];
    $("devLx").checked = !!saved.devLx;

    function build() {
      const camp = $("devCamp").value, wx = $("devWx").value;
      const home = !camp;
      // The home page has no weather scene of its own, so only the season applies there.
      ["devWx", "devTime", "devTemp", "devLx"].forEach((id) => { $(id).disabled = home; });
      $("devTime").disabled = home || !wx;
      $("devTemp").disabled = home || !wx;
      const q = new URLSearchParams();
      if ($("devSeason").value) q.set("season", $("devSeason").value);
      if (!home && wx) {
        q.set("weather", wx);
        if ($("devTime").value) q.set("time", "night");
        if ($("devTemp").value !== "") q.set("temp", $("devTemp").value);
      }
      if (!home && $("devLx").checked) q.set("lightning", "on");
      const path = "/" + (camp ? camp + "/" : "") + (q.toString() ? "?" + q : "");
      url.value = location.origin + path;
      open.href = path;
      try { localStorage.setItem("devpanel", JSON.stringify(Object.assign(Object.fromEntries(["devCamp", "devWx", "devTime", "devSeason", "devTemp"].map((k) => [k, $(k).value])), { devLx: $("devLx").checked }))); } catch (e) { /* private mode */ }
    }
    form.addEventListener("input", build);
    form.addEventListener("submit", (e) => { e.preventDefault(); window.open(open.getAttribute("href"), "_blank", "noopener"); });
    url.addEventListener("focus", () => url.select());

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
