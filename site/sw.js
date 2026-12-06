"use strict";
// Shows push notifications sent from the alerts page, and opens the camp page when one is tapped.
self.addEventListener("push", (event) => {
  let note = {};
  try { note = event.data.json(); } catch (e) { /* no readable message */ }
  event.waitUntil(self.registration.showNotification(String(note.title || "Council camps"), {
    body: String(note.body || ""),
    tag: note.tag ? String(note.tag) : undefined,
    icon: "/assets/icon.png",
    badge: "/assets/icon.png",
    data: { url: String(note.url || "/") },
  }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  let url = new URL("/", self.location.origin);
  try {
    const wanted = new URL(event.notification.data.url, self.location.origin);
    if (wanted.origin === self.location.origin) url = wanted; // never open another site
  } catch (e) { /* keep the home page */ }
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
    const open = windows.find((w) => w.url === url.href && "focus" in w);
    return open ? open.focus() : self.clients.openWindow(url.href);
  }));
});
