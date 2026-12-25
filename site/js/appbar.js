"use strict";
// Bottom tab bar on phones for every page except the camp pages (those build their own in simplify.js).
//   Staff pages: Home plus the tools this account has (Schedule, Sign up, Hours, Alert, Hunt, TV); "More" if they don't fit.
//   Public pages: the camp's tabs (Camp, Do, Hunt, Alerts, Help) when the page belongs to a camp, otherwise Camps, Alerts, Staff.
// Stands alone (no common.js) so pages like developer.html can use it. window.staffTools() is shared with staff.js.
(() => {
  const PAGES = { fasr: "flamingarrow", shsr: "sandhill", cs: "soule", cojb: "brorein" };
  const path = location.pathname.replace(/\/index\.html$/, "/");
  const query = new URLSearchParams(location.search);
  const ICON = {
    home: "M12 3 2 12h3v8h6v-5h2v5h6v-8h3Z",
    camps: "M12 2 2 21h7l3-6 3 6h7Z",
    schedule: "M7 2v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2Zm-2 8h14v10H5Zm2 2v2h2v-2Zm4 0v2h2v-2Zm4 0v2h2v-2Z",
    signup: "M15 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm0 2c-2.7 0-8 1.3-8 4v2h16v-2c0-2.7-5.3-4-8-4ZM6 10V7H4v3H1v2h3v3h2v-3h3v-2Z",
    hours: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16Zm1 3h-2v6l5 3 1-1.7-4-2.3Z",
    alert: "M3 10v4h3l5 4V6L6 10Zm13.5 2A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4ZM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6Z",
    hunt: "M5 3h14v3a5 5 0 0 1-4 4.9V13h2v2H7v-2h2v-2.1A5 5 0 0 1 5 6Zm2 2v1a3 3 0 0 0 6 0V5Zm1 13h8v3H8Z",
    slides: "M3 4h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-7v2h3v2H7v-2h3v-2H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm1 2v10h16V6Zm2 8 3-4 2 2.5 2-3 4 4.5Z",
    more: "M5 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z",
    camp: "M12 2 2 21h7l3-6 3 6h7Z",
    todo: "M14 6l-3.75 5 2.85 3.8-1.6 1.2C9.81 13.75 7 10 7 10l-6 8h22Z",
    bell: "M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1Z",
    help: "M12 2 1 21h22Zm1 15h-2v-2h2Zm0-4h-2V9h2Z",
    staff: "M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5Zm0 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6Zm0 8c2 0 4 1 4.5 2.3A6.9 6.9 0 0 1 12 19a6.9 6.9 0 0 1-4.5-2.7C8 15 10 14 12 14Z",
  };

  /* ---------- Which staff tools this account has (cached for the visit) ---------- */
  const ask = (url) => fetch(url, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  let loading = null;
  window.staffTools = (fresh) => {
    if (!loading || fresh) {
      loading = Promise.all([ask("/api/staff/schedule"), ask("/api/staff/tradingpost"), ask("/api/staff/alerts"), ask("/api/staff/hunt"), ask("/api/staff/slides"), ask("/.auth/me")]).then(([schedule, hours, alerts, hunt, slides, auth]) => {
        const data = { schedule, hours, alerts, hunt, slides, user: auth && auth.clientPrincipal ? auth.clientPrincipal.userDetails : "", roles: auth && auth.clientPrincipal ? auth.clientPrincipal.userRoles || [] : [] };
        data.tools = [
          schedule && schedule.me.coordinate.length && "schedule",
          schedule && schedule.me.signup.length && "signup",
          hours && "hours",
          alerts && "alert",
          hunt && hunt.camps && hunt.camps.length && "hunt",
          slides && slides.camps && slides.camps.length && "slides",
        ].filter(Boolean);
        try { sessionStorage.setItem("staffTools", JSON.stringify({ at: Date.now(), tools: data.tools })); } catch (e) { /* ignore */ }
        return data;
      });
    }
    return loading;
  };
  const cachedTools = () => { try { const c = JSON.parse(sessionStorage.getItem("staffTools") || "null"); return c && Date.now() - c.at < 30 * 60000 ? c.tools : null; } catch (e) { return null; } };

  const STAFF_PAGES = ["/staff.html", "/coordinator.html", "/coordinator", "/campmaster.html", "/campmaster", "/tradingpost.html", "/sendalert.html", "/huntmaster.html", "/huntmaster", "/slideshow.html", "/slideshow", "/developer.html", "/developer"];
  const isStaff = STAFF_PAGES.includes(path) && !document.querySelector("main.signin"); // sign-in page shown in place of a staff page
  const keepCamp = query.get("camp") && PAGES[query.get("camp")] ? "?camp=" + query.get("camp") : "";
  const TOOLS = {
    schedule: { label: "Schedule", href: "/coordinator.html", icon: "schedule", match: ["/coordinator.html", "/coordinator"] },
    signup: { label: "Sign up", href: "/campmaster.html", icon: "signup", match: ["/campmaster.html", "/campmaster"] },
    hours: { label: "Hours", href: "/tradingpost.html", icon: "hours", match: ["/tradingpost.html"] },
    alert: { label: "Alert", href: "/sendalert.html", icon: "alert", match: ["/sendalert.html"] },
    hunt: { label: "Hunt", href: "/huntmaster.html", icon: "hunt", match: ["/huntmaster.html", "/huntmaster"] },
    slides: { label: "TV", href: "/slideshow.html", icon: "slides", match: ["/slideshow.html", "/slideshow"] },
  };

  function draw(tabs) {
    if (!tabs.length) return;
    const old = document.querySelector("nav.tabbar.app");
    const nav = document.createElement("nav");
    nav.className = "tabbar app";
    nav.setAttribute("aria-label", isStaff ? "Staff tools" : "Site");
    for (const t of tabs) {
      const a = document.createElement("a");
      a.className = "tab" + (t.on ? " on" : "") + (t.cls ? " " + t.cls : "");
      a.href = t.href;
      if (t.on) a.setAttribute("aria-current", "page");
      a.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="' + ICON[t.icon] + '"/></svg>';
      const label = document.createElement("span");
      label.textContent = t.label;
      a.append(label);
      nav.append(a);
    }
    if (old) old.replaceWith(nav);
    else document.body.append(nav);
    document.documentElement.classList.add("has-tabbar");
  }

  function staffTabs(tools) {
    const list = tools.map((k) => ({ ...TOOLS[k], href: TOOLS[k].href + keepCamp, on: TOOLS[k].match.includes(path) }));
    const home = { label: "Staff home", icon: "home", href: "/staff.html" + keepCamp, on: path === "/staff.html" };
    if (list.length <= 4) return [home, ...list];
    // Five tools: the first three keep their places; the last tab is the tool you're on, or More (Staff home has them all).
    const current = list.slice(3).find((t) => t.on);
    return [home, ...list.slice(0, 3), current || { label: "More", icon: "more", href: "/staff.html" + keepCamp + "#tools", on: false }];
  }

  if (isStaff) {
    const known = cachedTools();
    draw(staffTabs(known || []));
    if (!known || path === "/staff.html") window.staffTools().then((d) => draw(staffTabs(d.tools)));
    document.documentElement.classList.add("app-staff");
    return;
  }

  /* ---------- Public pages ---------- */
  const camp = PAGES[document.body.dataset.camp] ? document.body.dataset.camp : PAGES[query.get("camp")] ? query.get("camp") : "";
  let betaOn = false;
  try { betaOn = localStorage.getItem("beta") === "on"; } catch (e) { betaOn = /beta=(true|1)/.test(location.search); }
  if (camp) {
    const page = "/" + PAGES[camp] + "/";
    const tabs = [{ label: "Camp", icon: "camp", href: page, on: path === page }];
    if (camp === "fasr") {
      tabs.push({ label: "Do", icon: "todo", href: "/flamingarrow/activities.html", on: path === "/flamingarrow/activities.html" });
      if (betaOn) tabs.push({ label: "Hunt", icon: "hunt", href: "/flamingarrow/hunt.html", on: path === "/flamingarrow/hunt.html" });
    }
    tabs.push({ label: "Alerts", icon: "bell", href: "/settings.html?camp=" + camp, on: path === "/settings.html" });
    tabs.push({ label: "Help", icon: "help", href: page + "#emergency", cls: "tab-help" });
    draw(tabs);
  } else {
    draw([
      { label: "Camps", icon: "camps", href: "/", on: path === "/" },
      { label: "Alerts", icon: "bell", href: "/settings.html", on: path === "/settings.html" },
      { label: "Staff", icon: "staff", href: "/staff.html", on: false },
    ]);
  }
})();
