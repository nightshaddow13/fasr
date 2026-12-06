"use strict";
// Phone notification settings. The browser owns the permission; this page asks for it and records which camps to follow.
(function () {
  const camps = [...document.querySelectorAll("#camps input")];
  const asked = new URLSearchParams(location.search).get("camp");
  const SLUG = { fasr: "flamingarrow", shsr: "sandhill", cs: "soule", cojb: "brorein" };
  if (SLUG[asked]) $("back").href = "/" + SLUG[asked] + "/";
  const say = (text, ok) => { $("msg").textContent = text; $("msg").className = "msg" + (ok ? " ok" : ""); };
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const installed = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  let registration = null, key = null;

  const post = (path, body) => fetch("/api/push/" + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .then(async (r) => { const d = await r.json().catch(() => null); if (!r.ok) throw new Error((d && d.error) || "Something went wrong. Try again."); return d; });
  const chosen = () => camps.filter((c) => c.checked).map((c) => c.value);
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
    const on = permission === "granted" && !!sub;
    $("status").textContent = on ? "Notifications are on for this phone." : "Notifications are off for this phone.";
    $("enable").hidden = on; $("save").hidden = !on; $("off").hidden = !on;
    if (on) {
      const mine = await post("mine", { endpoint: sub.endpoint }).catch(() => null);
      camps.forEach((c) => { c.checked = !!(mine && mine.camps && mine.camps.includes(c.value)); });
    } else if (!chosen().length) camps.forEach((c) => { c.checked = asked ? c.value === asked : true; });
  }

  $("enable").onclick = async () => {
    if (!chosen().length) return say("Pick at least one camp.");
    $("enable").disabled = true;
    try {
      // This must run straight from the tap, or browsers will not show the permission question.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") { await draw(); return say(permission === "denied" ? "" : "Notifications were not turned on."); }
      const sub = (await registration.pushManager.getSubscription()) || (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }));
      await post("subscribe", { subscription: sub.toJSON(), camps: chosen() });
      await draw();
      say("Notifications are on.", true);
    } catch (e) { say("Could not turn on notifications. " + (e.message || "")); }
    $("enable").disabled = false;
  };
  $("save").onclick = async () => {
    if (!chosen().length) return say("Pick at least one camp, or turn notifications off.");
    try {
      const sub = await registration.pushManager.getSubscription();
      await post("subscribe", { subscription: sub.toJSON(), camps: chosen() });
      say("Saved.", true);
    } catch (e) { say(e.message); }
  };
  $("off").onclick = async () => {
    try {
      const sub = await registration.pushManager.getSubscription();
      if (sub) { await post("unsubscribe", { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
      await draw();
      say("Notifications are off.", true);
    } catch (e) { say("Could not turn them off. " + e.message); }
  };
  $("recheck").onclick = () => draw();
  // Coming back from the browser's settings page.
  document.addEventListener("visibilitychange", () => { if (!document.hidden) draw(); });
  draw().catch(() => { $("status").textContent = "Could not load notification settings."; });
})();
