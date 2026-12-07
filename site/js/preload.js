"use strict";
// Home page: once it has loaded and the browser is idle, quietly fetch every picture the camp pages and their opening animations use,
// so they appear instantly when someone taps through to a camp.
(function () {
  const IMAGES = [
    "logo.png", "logo-bare.png", "arrow.png", "icon.png",
    "camps/council.png", "camps/shsr.png", "camps/shsr-bare.png", "camps/cs.png", "camps/cs-bare.png", "camps/cojb.png", "camps/cojb-bare.png",
    "camps/cs-gull1l.png", "camps/cs-gull1r.png", "camps/cs-gull2l.png", "camps/cs-gull2r.png",
    "camps/shsr-b1body.png", "camps/shsr-b1w0.png", "camps/shsr-b2body.png", "camps/shsr-b2w0.png", "camps/shsr-b2w1.png", "camps/shsr-b3body.png", "camps/shsr-b3w0.png", "camps/shsr-b3w1.png",
  ];
  const keep = [];
  function go() {
    IMAGES.forEach((name, i) => setTimeout(() => { const img = new Image(); img.decoding = "async"; if ("fetchPriority" in img) img.fetchPriority = "low"; img.src = "/assets/" + name; keep.push(img); }, i * 40));
  }
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 300));
  if (document.readyState === "complete") idle(go); else window.addEventListener("load", () => idle(go));
})();
