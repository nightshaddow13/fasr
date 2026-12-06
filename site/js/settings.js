"use strict";
// Phone notification settings. The browser owns the permission; this page asks for it and records which camps to follow.
(function () {
  const NAMES = { fasr: "Flaming Arrow Scout Reservation", shsr: "Sand Hill Scout Reservation", cs: "Camp Soule", cojb: "Camp Owen J. Brorein" };
  const MEETING = /roundtable|committee|meeting|training/i; // district business is not a camp event to follow
  const MAX_DAYS = 365;
  const rows = {};
  for (const id in NAMES) {
    const box = el("div", "follow"), label = el("label"), check = el("input"), name = el("span", "", " " + NAMES[id]);
    check.type = "checkbox"; check.value = id; label.append(check, name);
    const date = el("input"); date.type = "date"; date.id = "until-" + id; date.min = today(); date.max = addDays(today(), MAX_DAYS); date.disabled = true;
    const lab = el("label", "small", "Until"); lab.htmlFor = date.id;
    const why = el("small", "small");
    date.oninput = () => { dirty = true; why.textContent = ""; };
    const bits = el("div", "until-bits");
    bits.append(lab, date, why);
    box.append(label, bits);
    $("camps").append(box);
    rows[id] = { check, date, why, fallback: null };
    check.onchange = () => { dirty = true; date.disabled = !check.checked; if (check.checked && !date.value && rows[id].fallback) { date.value = rows[id].fallback.date; why.textContent = rows[id].fallback.why; } };
  }
  const camps = Object.values(rows).map((r) => r.check);
  const asked = new URLSearchParams(location.search).get("camp");
  const SLUG = { fasr: "flamingarrow", shsr: "sandhill", cs: "soule", cojb: "brorein" };
  if (SLUG[asked]) $("back").href = "/" + SLUG[asked] + "/";
  const say = (text, ok) => { $("msg").textContent = text; $("msg").className = "msg" + (ok ? " ok" : ""); };
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const installed = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  let registration = null, key = null, dirty = false;

  const post = (path, body) => fetch("/api/push/" + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .then(async (r) => { const d = await r.json().catch(() => null); if (!r.ok) throw new Error((d && d.error) || "Something went wrong. Try again."); return d; });
  // { camp: last day } for the camps ticked.
  const chosen = () => Object.fromEntries(Object.entries(rows).filter(([, r]) => r.check.checked && r.date.value).map(([id, r]) => [id, r.date.value]));
  // The camps and dates to save, or null (with a message) if something is missing.
  function valid() {
    const follows = chosen();
    if (!ticked()) return say("Pick at least one camp."), null;
    if (Object.keys(follows).length !== ticked()) return say("Pick an end date for each camp."), null;
    const bad = Object.entries(follows).find(([, d]) => d < today() || d > addDays(today(), MAX_DAYS));
    return bad ? (say("The end date for " + NAMES[bad[0]] + " must be between today and a year from now."), null) : follows;
  }
  const ticked = () => camps.filter((c) => c.checked).length;
  const set = (id, on, date, why) => { const r = rows[id]; r.check.checked = on; r.date.disabled = !on; r.date.value = date || ""; r.why.textContent = why || ""; };

  // Default end date for a camp: the end of an event happening there today, otherwise this Sunday.
  const sunday = () => addDays(today(), (7 - new Date(today() + "T12:00:00Z").getUTCDay()) % 7);
  async function defaultFor(id) {
    const weekend = { date: sunday(), why: "End of this weekend" };
    try {
      const get = (url) => fetch(url).then((r) => (r.ok ? r.json() : Promise.reject()));
      const [file, feeds] = await Promise.all([id === "fasr" ? get("/data/events.json").catch(() => null) : null, get("/api/events?camp=" + id)]);
      const now = today();
      const active = mergeEvents(file && file.events, feeds.heartland, feeds.council)
        .filter((e) => e.start <= now && e.end >= now && !MEETING.test(e.title) && e.end <= addDays(now, MAX_DAYS))
        .sort((a, b) => b.end.localeCompare(a.end))[0];
      return active ? { date: active.end, why: "End of " + active.title } : weekend;
    } catch (e) { return weekend; }
  }
  const defaults = Promise.all(Object.keys(NAMES).map(async (id) => { rows[id].fallback = await defaultFor(id); }));
  const keyBytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

  function steps() {
    const list = ios ? ["Open the Settings app and tap Notifications.", "Find this site (its Home Screen name) in the list.", "Turn on Allow Notifications."]
      : /Android/.test(ua) ? ["Tap the lock or tune icon next to the address (or the three dots, then Settings, then Site settings).", "Tap Permissions, then Notifications.", "Choose Allow, then come back to this page."]
      : ["Click the lock or tune icon at the left of the address bar.", "Find Notifications and set it to Allow (or use Site settings).", "Reload this page."];
    $("deniedSteps").replaceChildren(...list.map((t) => el("li", "", t)));
  }

  async function draw() {
    $("iosHelp").hidden = !(ios && !installed);
    $("deniedHelp").hidden = true;
    $("panel").hidden = true;
    if (!supported) return $("status").replaceChildren(document.createTextNode(ios && !installed ? "" : "This browser cannot receive notifications.")), void ($("panel").hidden = true);
    if (!key) {
      try { key = (await fetch("/api/push/key").then((r) => (r.ok ? r.json() : Promise.reject()))).key; }
      catch (e) { return void ($("status").textContent = "Phone notifications are not available yet."); }
    }
    if (!registration) registration = await navigator.serviceWorker.register("/sw.js");
    const sub = await registration.pushManager.getSubscription();
    const permission = Notification.permission;
    if (permission === "denied") { steps(); $("deniedHelp").hidden = false; $("status").textContent = ""; return; }
    $("panel").hidden = false;
    const mine = sub ? await post("mine", { endpoint: sub.endpoint }).catch(() => null) : null;
    const follows = (mine && mine.follows) || {};
    const following = permission === "granted" && !!sub && Object.keys(follows).length > 0;
    await defaults;
    $("status").textContent = following ? "Notifications are on for this phone." : permission === "granted" && sub ? "Your alerts have ended. Pick camps and dates to turn them on again." : "Notifications are off for this phone.";
    $("enable").hidden = following; $("save").hidden = !following; $("off").hidden = !following;
    if (dirty) return; // do not overwrite choices being made
    if (following) {
      for (const id in NAMES) set(id, id in follows, follows[id], "");
    } else {
      const pick = asked in NAMES ? asked : "fasr", fb = rows[pick].fallback || {};
      for (const id in NAMES) set(id, id === pick, id === pick ? fb.date : "", id === pick ? fb.why : "");
    }
  }

  $("enable").onclick = async () => {
    const follows = valid();
    if (!follows) return;
    $("enable").disabled = true;
    try {
      // This must run straight from the tap, or browsers will not show the permission question.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") { await draw(); return say(permission === "denied" ? "" : "Notifications were not turned on."); }
      const sub = (await registration.pushManager.getSubscription()) || (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }));
      await post("subscribe", { subscription: sub.toJSON(), follows });
      dirty = false;
      await draw();
      say("Notifications are on.", true);
    } catch (e) { say("Could not turn on notifications. " + (e.message || "")); }
    $("enable").disabled = false;
  };
  $("save").onclick = async () => {
    const follows = valid();
    if (!follows) return;
    try {
      const sub = await registration.pushManager.getSubscription();
      await post("subscribe", { subscription: sub.toJSON(), follows });
      dirty = false;
      await draw();
      say("Saved.", true);
    } catch (e) { say(e.message); }
  };
  $("off").onclick = async () => {
    try {
      const sub = await registration.pushManager.getSubscription();
      if (sub) { await post("unsubscribe", { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
      dirty = false;
      await draw();
      say("Notifications are off.", true);
    } catch (e) { say("Could not turn them off. " + e.message); }
  };
  $("recheck").onclick = () => draw();
  // Coming back from the browser's settings page.
  document.addEventListener("visibilitychange", () => { if (!document.hidden) draw(); });
  draw().catch(() => { $("status").textContent = "Could not load notification settings."; });
})();
