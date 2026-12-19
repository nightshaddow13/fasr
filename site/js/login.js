"use strict";
// Staff sign-in choice. Azure serves this page in place of any staff page when nobody is signed in (401 in
// staticwebapp.config.json), so the address still shows the page they wanted: send them back there after signing in.
(() => {
  const here = location.pathname === "/login.html" ? new URLSearchParams(location.search).get("to") || "/staff.html" : location.pathname + location.search + location.hash;
  const back = here.startsWith("/") && !here.startsWith("//") && !here.startsWith("/.auth") ? here : "/staff.html";
  for (const [id, provider] of [["msBtn", "aad"], ["ghBtn", "github"]]) {
    if (document.getElementById(id)) document.getElementById(id).href = "/.auth/login/" + provider + "?post_login_redirect_uri=" + encodeURIComponent(back);
  }
  // "No access" page: say which account is signed in, since the usual mix-up is the wrong one.
  const as = document.getElementById("as");
  if (as) fetch("/.auth/me").then((r) => r.json()).then((d) => {
    const p = d && d.clientPrincipal;
    if (p) as.textContent = " as " + p.userDetails + " (" + (p.identityProvider === "aad" ? "Microsoft" : "GitHub") + ")";
  }).catch(() => {});
})();
