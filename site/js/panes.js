"use strict";
// Splits a staff page into tabs: each <section class="pane" id="…" data-label="…"> becomes one tab in a sticky
// row at the top, and only the chosen one shows. The choice is kept in the address (#id), so reloads and links
// land on the same tab. window.showPane(id) switches from code; [data-go="id"] buttons switch on click;
// window.paneCount(id, n) puts a small count on a tab (0 or "" hides it).
(() => {
  const panes = [...document.querySelectorAll("section.pane")];
  if (!panes.length) return;
  const nav = document.createElement("nav");
  nav.className = "pane-nav";
  nav.setAttribute("role", "tablist");
  const tabs = new Map();
  for (const p of panes) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "pane-tab";
    b.setAttribute("role", "tab");
    b.setAttribute("aria-controls", p.id);
    b.textContent = p.dataset.label;
    const n = document.createElement("span");
    n.className = "pane-count";
    n.hidden = true;
    b.append(n);
    b.onclick = () => show(p.id, true);
    tabs.set(p.id, b);
    nav.append(b);
    p.setAttribute("role", "tabpanel");
  }
  panes[0].before(nav);

  function show(id, user) {
    const pane = panes.find((p) => p.id === id) || panes[0];
    for (const p of panes) {
      p.hidden = p !== pane;
      tabs.get(p.id).setAttribute("aria-selected", p === pane);
      tabs.get(p.id).classList.toggle("on", p === pane);
    }
    if (location.hash !== "#" + pane.id) history.replaceState(null, "", location.pathname + location.search + "#" + pane.id);
    tabs.get(pane.id).scrollIntoView({ block: "nearest", inline: "center" });
    // Coming from a tab tap lower down the page, bring the tab row back to the top.
    if (user && nav.getBoundingClientRect().top < 0) nav.scrollIntoView({ block: "start" });
    return pane;
  }
  window.showPane = show;
  window.paneCount = (id, n) => {
    const b = tabs.get(id);
    if (!b) return;
    const c = b.querySelector(".pane-count");
    c.hidden = !n;
    c.textContent = n || "";
  };
  document.addEventListener("click", (e) => {
    const go = e.target.closest("[data-go]");
    if (go) { e.preventDefault(); show(go.dataset.go, true); return; }
    const a = e.target.closest('a[href^="#"]');
    const target = a && a.getAttribute("href").length > 1 && document.getElementById(a.getAttribute("href").slice(1));
    const pane = target && target.closest("section.pane");
    if (pane) show(pane.id);
  });
  addEventListener("hashchange", () => {
    const t = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    const p = t && (t.matches("section.pane") ? t : t.closest("section.pane"));
    if (p) show(p.id);
  });
  // Land on the tab named in the address, or the tab holding the element it names.
  const named = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
  const start = named && (named.matches("section.pane") ? named : named.closest("section.pane"));
  show(start ? start.id : panes[0].id);
})();
