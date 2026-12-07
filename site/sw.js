"use strict";
// Service worker: keeps the camp pages available offline (camps have patchy signal) and shows push notifications.
// Live data (alerts, lightning, weather, hours, events) and signed-in pages are never stored: they come from the network or not at all.
const CACHE = "camps-v56";
const PAGES = ["/", "/flamingarrow/", "/sandhill/", "/soule/", "/brorein/", "/settings.html"];
const FILES = [
  "/css/site.css", "/css/themes.css", "/css/weather.css", "/css/notices.css",
  "/js/common.js", "/js/merge.js", "/js/home.js", "/js/sections.js", "/js/lightning.js", "/js/weather.js", "/js/wx.js", "/js/intro.js", "/js/alerts.js", "/js/hours.js", "/js/settings.js", "/js/pwa.js", "/js/season.js",
  "/assets/icon.png", "/assets/logo.png", "/assets/logo-bare.png", "/assets/arrow.png", "/assets/camps/council.png", "/assets/camps/shsr.png", "/assets/camps/cs.png", "/assets/camps/cojb.png",
  "/js/preload.js", "/assets/camps/shsr-bare.png", "/assets/camps/cs-bare.png", "/assets/camps/cojb-bare.png", "/assets/camps/council-bare.png", "/assets/camps/council-sun.png", "/assets/camps/council-rays.png", "/assets/camps/council-top.png", "/assets/camps/cs-gull1l.png", "/assets/camps/cs-gull1r.png", "/assets/camps/cs-gull2l.png", "/assets/camps/cs-gull2r.png",
  "/assets/camps/shsr-b1body.png", "/assets/camps/shsr-b1w0.png", "/assets/camps/shsr-b2full.png", "/assets/camps/shsr-b3body.png", "/assets/camps/shsr-b3w0.png", "/assets/camps/shsr-b3w1.png", "/assets/camps/shsr-b1w0-k.png", "/assets/camps/shsr-b3w0-k.png", "/assets/camps/shsr-b3w1-k.png",
];
const NEVER = /^\/(api\/|\.auth\/|campmaster|staff\.html|tradingpost\.html|sendalert\.html|sw\.js)/; // live data and staff pages
const WAIT_MS = 3000; // on a weak connection, use the saved copy after this long

self.addEventListener("install", (event) => {
  // One missing file must not stop the rest from being saved.
  event.waitUntil(caches.open(CACHE).then((cache) => Promise.all([...PAGES, ...FILES].map((url) => cache.add(url).catch(() => {})))));
  self.skipWaiting();
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((names) => Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});

// Network first (so a new version shows up right away), saved copy when offline or slow. Images: saved copy first.
async function networkFirst(request, fallback) {
  const cache = await caches.open(CACHE);
  const fresh = fetch(request).then((response) => {
    if (response.ok && response.type === "basic" && !response.redirected) cache.put(request, response.clone());
    return response;
  });
  try {
    return await Promise.race([fresh, new Promise((_, reject) => setTimeout(reject, WAIT_MS))]);
  } catch (e) {
    const saved = (await cache.match(request, { ignoreSearch: true })) || (fallback && (await cache.match(fallback)));
    return saved || fresh; // nothing saved: wait for the network
  }
}
async function imageFirst(request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok && response.type === "basic") cache.put(request, response.clone());
  return response;
}
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || NEVER.test(url.pathname)) return;
  if (request.mode === "navigate") return void event.respondWith(networkFirst(request, "/"));
  if (/\.(png|jpe?g|webp|svg|ico)$/.test(url.pathname)) return void event.respondWith(imageFirst(request));
  event.respondWith(networkFirst(request));
});

// Push notifications from the alerts page; tapping one opens the camp page.
self.addEventListener("push", (event) => {
  let note = {};
  try { note = event.data.json(); } catch (e) { /* no readable message */ }
  event.waitUntil(self.registration.showNotification(String(note.title || "Council camps"), {
    body: String(note.body || ""),
    tag: note.tag ? String(note.tag) : undefined,
    icon: "/assets/icons/icon-192.png",
    badge: "/assets/icon.png",
    data: { url: String(note.url || "/") },
    // Warnings stay on screen until dismissed and buzz in a longer pattern (Android; sound itself is the phone's own setting).
    ...(note.level === "warning" ? { requireInteraction: true, vibrate: [300, 120, 300, 120, 700], renotify: !!note.tag } : {}),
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
