"use strict";
// Staff home: one sign-in, then only the tools this account has. The server still checks every request.
const asked = new URLSearchParams(location.search).get("camp");
const camp = ["fasr", "shsr", "cs", "cojb"].includes(asked) ? asked : "";
const PAGES = { fasr: "flamingarrow", shsr: "sandhill", cs: "soule", cojb: "brorein" };
if (camp) $("back").href = "/" + PAGES[camp] + "/";
const ask = (path) => fetch(path, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
Promise.all([ask("/api/staff/tradingpost"), ask("/api/staff/alerts"), ask("/.auth/me"), ask("/api/staff/schedule"), ask("/api/staff/hunt")]).then(([hours, alerts, auth, schedule, hunt]) => {
  const query = camp ? "?camp=" + camp : "";
  const tools = [
    schedule && schedule.me.coordinate.length && ["Campmaster schedule", "Add the units coming to camp, mark events that need campmasters, and fill each weekend's Primary and Secondary.", "/coordinator.html" + query],
    schedule && schedule.me.signup.length && ["Campmaster sign-up", "Sign up to be a weekend's Primary or Secondary campmaster.", "/campmaster.html" + query],
    hunt && hunt.camps.length && ["Scavenger hunt scorecard", "See who's playing, their scores, and mark written answers. Set the answer key.", "/huntmaster.html"],
    hours && ["Trading post hours", "Set the weekly hours shown on the camp page.", "/tradingpost.html" + query],
    alerts && ["Send an alert", "Post a notice on the camp page and notify phones.", "/sendalert.html" + query],
  ].filter(Boolean);
  const name = auth && auth.clientPrincipal && auth.clientPrincipal.userDetails;
  $("who").textContent = name ? "Signed in as " + name : "";
  if (!tools.length) return void ($("loadMsg").textContent = "Your account does not have any staff tools yet. Ask the site admin for an invitation.");
  $("tools").replaceChildren(...tools.map(([name, text, href]) => {
    const card = el("div", "torn");
    card.append(el("h3", "", name), el("p", "", text), Object.assign(el("a", "btn", "Open"), { href }));
    return card;
  }));
});
