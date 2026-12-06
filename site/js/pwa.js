"use strict";
// App support: registers the service worker, offers "Install app", and warns when the page is a saved copy.
(function () {
  if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));

  // Offline: say so plainly, because live lightning, weather and alerts cannot update.
  const bar = document.createElement("div");
  bar.className = "offline";
  bar.setAttribute("role", "status");
  bar.hidden = navigator.onLine;
  bar.textContent = "You are offline. This is a saved copy; lightning, weather and alerts may be out of date. In an emergency call 911.";
  document.body.prepend(bar);
  const sync = () => { bar.hidden = navigator.onLine; };
  addEventListener("online", sync);
  addEventListener("offline", sync);

  // Install button in the footer (Android, Chrome, Edge); iPhones get the Home Screen steps instead.
  const footer = document.querySelector("footer .wrap");
  if (!footer || matchMedia("(display-mode: standalone)").matches || navigator.standalone === true) return;
  const line = document.createElement("div");
  line.className = "install";
  line.hidden = true;
  footer.append(line);
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  if (ios) {
    line.textContent = "Install this site as an app: tap Share, then Add to Home Screen.";
    line.hidden = false;
  }
  else {
    // Until the browser offers its own install button (or if it never does), say where to find it.
    line.textContent = "Install this site as an app: open your browser menu and choose Install app or Add to Home screen.";
    line.hidden = false;
  }
  let prompt = null;
  addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    prompt = event;
    const button = document.createElement("button");
    button.className = "btn ghost";
    button.textContent = "Install app";
    button.onclick = async () => { prompt.prompt(); await prompt.userChoice.catch(() => {}); prompt = null; line.hidden = true; };
    line.replaceChildren(button);
    line.hidden = false;
  });
  addEventListener("appinstalled", () => { line.hidden = true; });
})();
