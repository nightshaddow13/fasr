"use strict";
// Staff notifications on this device (coordinator sign-up notices, campmaster shift alerts). Same push setup as the public
// phone alerts (settings.js): the browser's own permission prompt, the site's public key, the service worker.
window.staffPush = (function () {
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  let registration = null, key = null;
  const keyBytes = (k) => { const s = atob(k.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (k.length % 4)) % 4)); return Uint8Array.from(s, (c) => c.charCodeAt(0)); };
  async function ready() {
    if (!supported) throw new Error("This browser can't get notifications. On an iPhone, add this site to your home screen first.");
    if (!key) {
      const r = await fetch("/api/push/key");
      if (!r.ok) throw new Error("Notifications aren't set up on the site yet.");
      key = (await r.json()).key;
    }
    if (!registration) registration = await navigator.serviceWorker.register("/sw.js");
    return registration;
  }
  async function api(action, body) {
    const r = await fetch("/api/staff/schedule/" + action, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => null);
    if (!r.ok || !d) throw new Error((d && d.error) || "Something went wrong. Try again.");
    return d;
  }
  return {
    supported,
    // What this device is set to: { coordinator: [camps], shifts }.
    async mine() {
      if (!supported || Notification.permission !== "granted") return { coordinator: [], shifts: false };
      const sub = await (await ready()).pushManager.getSubscription();
      return sub ? api("notify-mine", { endpoint: sub.endpoint }) : { coordinator: [], shifts: false };
    },
    // Save this device's settings. Turning something on asks the browser for permission (must run straight from a tap).
    async set(settings) {
      const reg = await ready();
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        if (!settings.shifts && !(settings.coordinator || []).length) return { coordinator: [], shifts: false };
        const permission = await Notification.requestPermission();
        if (permission !== "granted") throw new Error(permission === "denied" ? "Notifications are blocked for this site. Allow them in your browser's settings, then try again." : "Notifications were not turned on.");
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
      }
      return api("notify", { subscription: sub.toJSON(), ...settings });
    },
  };
})();
