"use strict";
// Sections start closed. A link to a section (for example "Emergency info") opens it.
(function () {
  function open(hash) {
    const section = hash.length > 1 && document.getElementById(hash.slice(1));
    if (section && section.matches("details")) section.open = true;
  }
  document.addEventListener("click", (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (link) open(link.getAttribute("href"));
  });
  addEventListener("hashchange", () => open(location.hash));
  open(location.hash);
})();
