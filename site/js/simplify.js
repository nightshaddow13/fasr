"use strict";
// Beta layout for the camp pages (only with ?beta=true; see common.js). It rearranges the classic page instead of
// replacing it, so the scripts that fill each part (home.js, hours.js, weather.js) keep working untouched:
//   - "Right now" card at the top: weather, this weekend's campmasters, trading post open/closed
//   - top buttons cut to Emergency and Maps, with small "All camps" and phone-alert links in the corners
//   - sections grouped into This weekend / Events / Things to do / Visit
//   - emergency info always open at the bottom, never hidden in a fold
//   - on phones, a bottom tab bar: Now, Events, Do, Map, Help
(() => {
  const main = document.querySelector("main");
  if (!beta || !main || !$("cmList")) return;
  const hero = document.querySelector("header.hero .wrap");
  const fold = (title, id) => {
    const d = el("details", "fold");
    if (id) d.id = id;
    const s = el("summary"), h = el("h2");
    h.append(el("span", "", title));
    s.append(h);
    d.append(s);
    return d;
  };
  const sectionOf = (child) => $(child) && $(child).closest("details");
  const opened = (d) => { if (d) d.open = true; };
  document.documentElement.classList.add("simple");

  /* ---------- Top: two buttons and two corner links ---------- */
  const sos = [...hero.querySelectorAll("a.sos")];
  const maps = sos.filter((a) => /map/i.test(a.textContent)).map((a) => ({ label: /digital/i.test(a.textContent) ? "Digital map" : /print/i.test(a.textContent) ? "Printable map" : "Camp map (PDF)", href: a.href, note: /digital/i.test(a.textContent) ? "Opens in Google Maps" : "PDF to print or save" }));
  const alerts = sos.find((a) => /alert/i.test(a.textContent));
  sos.forEach((a) => a.remove());
  const corner = el("div", "hero-mini");
  const back = Object.assign(el("a", "corner back", "All camps"), { href: "/" });
  back.prepend(el("span", "", "← "));
  corner.append(back);
  if (alerts) {
    const bell = Object.assign(el("a", "corner bell"), { href: alerts.getAttribute("href"), title: "Phone alerts" });
    bell.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1Z"/></svg><span>Alerts</span>';
    corner.append(bell);
  }
  const top = el("div", "top-actions");
  const sosBtn = Object.assign(el("a", "sos-red", "Emergency"), { href: "#emergency" });
  top.append(sosBtn);
  let mapBtn = null;
  if (maps.length) {
    mapBtn = el("button", "sos-map", "Maps");
    mapBtn.type = "button";
    top.append(mapBtn);
  }
  hero.append(top, corner);

  /* ---------- Maps sheet (hero button and the Map tab) ---------- */
  const sheet = el("div", "sheet");
  sheet.hidden = true;
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-label", "Camp maps");
  const panel = el("div", "sheet-panel");
  panel.append(el("h3", "", "Camp maps"));
  maps.forEach((m) => {
    const a = Object.assign(el("a", "sheet-link"), { href: m.href, target: "_blank", rel: "noopener" });
    a.append(el("b", "", m.label), el("span", "small", m.note));
    panel.append(a);
  });
  const close = el("button", "btn ghost", "Close");
  close.type = "button";
  panel.append(close);
  sheet.append(panel);
  document.body.append(sheet);
  const showMaps = () => { sheet.hidden = false; panel.querySelector("a").focus(); };
  const hideMaps = () => { sheet.hidden = true; };
  if (mapBtn) mapBtn.onclick = showMaps;
  close.onclick = hideMaps;
  sheet.addEventListener("click", (e) => { if (e.target === sheet) hideMaps(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") hideMaps(); });

  /* ---------- Sections: This weekend / Events / Things to do / Visit, emergency open at the bottom ---------- */
  const oldCm = sectionOf("cmList"), oldTp = $("tradingpost"), oldFc = $("forecast"), oldEv = sectionOf("evSoon");
  const weekend = fold("This weekend", "weekend");
  const part = (title, id, nodes) => {
    const box = el("div", "wk-part");
    box.id = id;
    box.append(title);
    nodes.forEach((n) => box.append(n));
    return box;
  };
  const fcTitle = $("fcTitle");
  const fcHead = el("h3");
  fcHead.append(fcTitle); // keeps its id so weather.js can still rename it
  weekend.append(
    part(el("h3", "", "Campmasters"), "campmasters", [$("cmList")]),
    part(el("h3", "", "Trading post"), "tradingpost", [$("tpBody")]),
    part(fcHead, "forecast", [...oldFc.children].filter((n) => n.tagName !== "SUMMARY")));
  oldTp.removeAttribute("id");
  oldFc.removeAttribute("id");
  main.prepend(weekend);
  [oldCm, oldTp, oldFc].forEach((d) => d.remove());
  oldEv.querySelector("summary span").textContent = "Events";
  oldEv.id = "events";
  weekend.after(oldEv);
  const todo = $("activities");
  if (todo) {
    oldEv.after(todo);
    const tag = todo.querySelector(".beta-tag");
    if (tag) tag.remove();
  }
  const visit = [...main.querySelectorAll("details.fold")].find((d) => /plan your visit/i.test(d.querySelector("summary").textContent));
  if (visit) {
    visit.querySelector("summary span").textContent = "Visit";
    visit.id = "visit";
    // The maps live in the Maps button and tab now; the address card keeps one link to the map in an app.
    visit.querySelectorAll(".actions a").forEach((a) => { if (/map/i.test(a.textContent)) a.remove(); });
    visit.querySelectorAll(".actions:empty").forEach((x) => x.remove());
  }
  const oldEm = $("emergency");
  const em = el("section", "emergency-box");
  em.id = "emergency";
  const emHead = el("h2");
  emHead.append(el("span", "", "Emergency info"));
  em.append(emHead, ...[...oldEm.children].filter((n) => n.tagName !== "SUMMARY"));
  oldEm.replaceWith(em);
  main.append(em);

  /* ---------- Right now card ---------- */
  const card = el("section", "torn now-card");
  card.id = "now";
  const rows = el("div", "now-rows");
  const row = (label, target) => {
    const r = el("div", "now-row");
    const k = el("div", "now-label", label), v = el("div", "now-value");
    r.append(k, v);
    if (target) {
      const go = Object.assign(el("a", "now-more", "Details"), { href: "#" + target });
      r.append(go);
    }
    rows.append(r);
    return v;
  };
  const wxVal = row("Weather", "forecast");
  const cmVal = row("Campmasters", "campmasters");
  const tpVal = row("Trading post", "tradingpost");
  card.append(el("h2", "now-title", "Right now"), rows);
  main.prepend(card);

  const wxNow = $("wxNow");
  function drawWx() {
    const now = wxNow && !wxNow.hidden ? wxNow.textContent.replace(/\s+/g, " ").trim() : "";
    const first = document.querySelector("#wxDays .wx-day, #wxDays > *");
    const next = first && first.textContent.trim() && !/not available/i.test(first.textContent) ? $("fcTitle").textContent : "";
    wxVal.replaceChildren(el("span", "", now || "Not available right now"));
    if (next) wxVal.append(el("span", "small", " · " + next + " below"));
  }
  function drawCm() {
    const cards = [...document.querySelectorAll("#cmList .cm")];
    const list = el("div", "now-people");
    cards.forEach((c) => {
      const name = c.querySelector(".name"), phone = c.querySelector("a.phone");
      const p = el("div", "now-person");
      p.append(el("span", "", name ? name.textContent : ""));
      if (phone) p.append(Object.assign(el("a", "now-call", /no campmaster/i.test(p.textContent) ? "Call the ranger" : "Call"), { href: phone.href, title: phone.textContent }));
      list.append(p);
    });
    cmVal.replaceChildren(cards.length ? list : el("span", "", "Loading…"));
  }
  function drawTp() {
    const n = document.querySelector("#tpBody .tp-now");
    tpVal.replaceChildren(el("span", n && n.classList.contains("open") ? "tp-open" : "", n ? n.textContent : tpLate ? "Hours aren't available right now. Ask at camp." : "Loading…"));
  }
  let tpLate = false;
  setTimeout(() => { tpLate = true; drawTp(); }, 10000);
  const watch = (node, fn) => { if (node) new MutationObserver(fn).observe(node, { childList: true, subtree: true, characterData: true, attributes: true }); fn(); };
  watch(wxNow, drawWx);
  watch($("wxDays"), drawWx);
  watch($("cmList"), drawCm);
  watch($("tpBody"), drawTp);

  /* ---------- Links to a part inside a section open that section ---------- */
  const reveal = (hash) => {
    const t = hash.length > 1 && document.getElementById(hash.slice(1));
    if (!t) return;
    opened(t.matches("details") ? t : t.closest("details"));
  };
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (a) reveal(a.getAttribute("href"));
  });
  reveal(location.hash);

  /* ---------- Phones: bottom tab bar ---------- */
  const tabs = el("nav", "tabbar");
  tabs.setAttribute("aria-label", "Page sections");
  const ICON = {
    now: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16Zm1 3h-2v6l5 3 1-1.7-4-2.3Z",
    events: "M7 2v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2Zm-2 8h14v10H5Z",
    todo: "M14 6l-3.75 5 2.85 3.8-1.6 1.2C9.81 13.75 7 10 7 10l-6 8h22Z",
    map: "M15 5.1 9 3 3 5v16l6-2.1 6 2.1 6-2V3Zm0 13.8-6-2.1V5.1l6 2.1Z",
    help: "M12 2 1 21h22Zm1 15h-2v-2h2Zm0-4h-2V9h2Z",
  };
  const tab = (key, label, onclick, cls) => {
    const b = el("button", "tab" + (cls ? " " + cls : ""));
    b.type = "button";
    b.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="' + ICON[key] + '"/></svg>';
    b.append(el("span", "", label));
    b.onclick = onclick;
    tabs.append(b);
  };
  const goTo = (node) => { opened(node.matches("details") ? node : null); node.scrollIntoView({ behavior: "smooth", block: "start" }); };
  tab("now", "Now", () => goTo(card));
  tab("events", "Events", () => goTo(oldEv));
  if (todo) tab("todo", "Do", () => goTo(todo));
  if (maps.length) tab("map", "Map", showMaps);
  tab("help", "Help", () => goTo(em), "tab-help");
  document.body.append(tabs);
})();
