// Developer preview dashboard: pick a camp, weather, time of day, season, temperature, a lightning alert, the thunderstorm banner\n// and a camp notice, and open that page in a new tab; and send a test phone alert to this device.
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
      el("div", { class: "dev-field" }, el("label", { for: "devLx", text: "Lightning alert" }), el("input", { id: "devLx", type: "checkbox" })),
      el("div", { class: "dev-field" }, el("label", { for: "devStorm", text: "Thunderstorm banner" }), el("input", { id: "devStorm", type: "checkbox" })),
      select("devNotice", "Camp notice", [["", "None"], ["info", "Notice"], ["warning", "Warning"]]),
      el("div", { class: "dev-field dev-wide" }, el("label", { for: "devNoticeText", text: "Notice text" }), el("input", { id: "devNoticeText", type: "text", maxlength: "240", placeholder: "This is a test notice." })));
    const url = el("input", { id: "devUrl", type: "text", readonly: "", "aria-label": "Preview address" });
    const open = el("a", { class: "btn", target: "_blank", rel: "noopener", text: "Preview in a new tab" });
    const hint = el("p", { class: "small dev-hint", role: "status" });
    box.append(el("h2", { id: "devTitle", text: "Developer preview" }),
      el("p", { class: "small", text: "Pick a camp and the conditions, then open the preview. Only that tab changes; the live forecast isn't touched." }),
      form, hint, el("div", { class: "dev-actions" }, url, open));

    const $ = (id) => box.querySelector("#" + id);
    for (const k of ["devCamp", "devWx", "devTime", "devSeason", "devTemp", "devNotice", "devNoticeText"]) if (saved[k] !== undefined) $(k).value = saved[k];
    $("devLx").checked = !!saved.devLx;
    $("devStorm").checked = !!saved.devStorm;

    // Alerts only show on a camp page: picking one while "Home page" is chosen moves the preview to a camp.
    let lastCamp = saved.lastCamp || "flamingarrow";
    function build(e) {
      const alertOn = $("devLx").checked || $("devStorm").checked || !!$("devNotice").value;
      if (!$("devCamp").value && alertOn && e && e.target && e.target.id !== "devCamp") {
        $("devCamp").value = lastCamp;
        hint.textContent = "Alerts show on a camp page, so the preview is now " + $("devCamp").selectedOptions[0].text + ". Pick another camp if you like.";
      } else if (!$("devCamp").value && alertOn) {
        hint.textContent = "Alerts show on a camp page: pick a camp to preview them.";
      } else if (!alertOn || (e && e.target && e.target.id === "devCamp")) hint.textContent = "";
      if ($("devCamp").value) lastCamp = $("devCamp").value;
      const camp = $("devCamp").value, wx = $("devWx").value;
      const home = !camp;
      // The home page has no weather scene of its own, so only the season applies there.
      ["devWx", "devTime", "devTemp"].forEach((id) => { $(id).disabled = home; });
      $("devNoticeText").disabled = !$("devNotice").value;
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
      if (!home && $("devStorm").checked) q.set("storm", "on");
      if (!home && $("devNotice").value) {
        q.set("notice", $("devNotice").value);
        if ($("devNoticeText").value.trim()) q.set("noticeText", $("devNoticeText").value.trim());
      }
      const path = "/" + (camp ? camp + "/" : "") + (q.toString() ? "?" + q : "");
      url.value = location.origin + path;
      open.href = path;
      try { localStorage.setItem("devpanel", JSON.stringify(Object.assign(Object.fromEntries(["devCamp", "devWx", "devTime", "devSeason", "devTemp", "devNotice", "devNoticeText"].map((k) => [k, $(k).value])), { devLx: $("devLx").checked, devStorm: $("devStorm").checked, lastCamp }))); } catch (e) { /* private mode */ }
    }
    form.addEventListener("input", build);
    form.addEventListener("change", build);
    form.addEventListener("submit", (e) => { e.preventDefault(); window.open(open.getAttribute("href"), "_blank", "noopener"); });
    url.addEventListener("focus", () => url.select());

    // Phone alert test: one notification to this device only, through the real push service.
    const pMsg = el("input", { id: "devPushText", type: "text", maxlength: "240", placeholder: "This is a test from the developer dashboard." });
    const pLvl = el("select", { id: "devPushLevel" });
    [["info", "Notice"], ["warning", "Warning"]].forEach(([v, t]) => pLvl.append(el("option", { value: v, text: t })));
    const pBtn = el("button", { type: "button", class: "btn", text: "Send a test to this device" });
    const pOut = el("p", { class: "small", role: "status" });
    box.append(el("h3", { text: "Test a phone alert" }),
      el("p", { class: "small", text: "Sends one notification to this phone or computer only, and only if it's signed up for phone alerts. Nobody else gets it." }),
      el("div", { class: "dev-grid" },
        el("div", { class: "dev-field dev-wide" }, el("label", { for: "devPushText", text: "Message" }), pMsg),
        el("div", { class: "dev-field" }, el("label", { for: "devPushLevel", text: "Type" }), pLvl)),
      el("div", { class: "dev-actions" }, pBtn), pOut);
    pBtn.addEventListener("click", async () => {
      pBtn.disabled = true;
      pOut.textContent = "Sending…";
      try {
        if (!("serviceWorker" in navigator) || !("PushManager" in window)) throw new Error("This browser can't receive phone alerts.");
        const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription();
        if (!sub) { pOut.replaceChildren("This device isn't signed up for phone alerts. Turn them on from ", el("a", { href: "/settings.html", text: "Phone alerts" }), " first, then come back."); return; }
        const r = await fetch("/api/dev/push-test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint, message: pMsg.value.trim(), level: pLvl.value }) });
        const d = await r.json().catch(() => ({}));
        pOut.textContent = r.ok ? "Sent. It should arrive on this device in a few seconds." : d.error || "The test could not be sent.";
      } catch (e) {
        pOut.textContent = e.message || "The test could not be sent.";
      } finally {
        setTimeout(() => { pBtn.disabled = false; }, 1500);
      }
    });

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
