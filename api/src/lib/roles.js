"use strict";
// Reads the header Static Web Apps adds for a signed-in user: a GitHub user (user = their username) or a Microsoft
// account (provider "aad"; user = their email address). Anything else is treated as signed out.
// Roles (a person can hold several; invite them in Azure > Role management, comma separated):
//   campadmin            everything at every camp, including alerts to all camps
//   campadmin_<camp>     everything at one camp: campmaster listings, trading post hours, that camp's alerts
//   campmaster           their own listing at any camp;   campmaster_<camp>   at one camp
//   tradingpost          trading post hours at any camp;  tradingpost_<camp>  at one camp
//   coordinator          campmaster scheduling (units at camp, weekends, assigning) at any camp;  coordinator_<camp>  at one camp
//   huntmaster           scavenger hunt scorecard and answer key at any camp;  huntmaster_<camp>  at one camp
//   slideshow            the TV slideshow (pictures, order, seconds per picture) at any camp;  slideshow_<camp>  at one camp
// <camp> is fasr, shsr, cs or cojb.
const CAMPS = require("./camps");
const CAMP_IDS = Object.keys(CAMPS);
const PROVIDERS = ["github", "aad"];

// A linked account on a campmaster record: a GitHub username, or the email of a Microsoft account. "" if none.
// Returns null when it is neither.
function accountOf(x) {
  const v = text(x, 100).replace(/^@/, "").toLowerCase();
  if (!v) return "";
  if (/^[a-z0-9-]{1,39}$/.test(v)) return v;
  if (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(v)) return v;
  return null;
}

function principal(header) {
  try {
    const p = JSON.parse(Buffer.from(header, "base64").toString("utf8"));
    const roles = Array.isArray(p.userRoles) ? p.userRoles : [];
    if (!PROVIDERS.includes(p.identityProvider) || !p.userDetails) return null;
    return { user: String(p.userDetails).toLowerCase(), provider: p.identityProvider, roles, admin: roles.includes("campadmin") };
  } catch (e) {
    return null;
  }
}
// Camps this person administers.
const manageable = (who) => (!who ? [] : who.admin ? CAMP_IDS : CAMP_IDS.filter((c) => who.roles.includes("campadmin_" + c)));
const manages = (who, camp) => manageable(who).includes(camp);
// Camps where they hold a role ("campmaster" or "tradingpost"); a camp admin holds every role at their camp.
const camps = (who, role) => (!who ? [] : CAMP_IDS.filter((c) => manages(who, c) || who.roles.includes(role) || who.roles.includes(role + "_" + c)));
const has = (who, role, camp) => camps(who, role).includes(camp);

// Every role name the site understands for a base role, for the route lists in staticwebapp.config.json.
const roleNames = (base) => ["campadmin", ...CAMP_IDS.map((c) => "campadmin_" + c), ...(base === "campadmin" ? [] : [base, ...CAMP_IDS.map((c) => base + "_" + c)])];

const reply = (status, body) => ({ status, body });
const fail = (status, error) => reply(status, { error });
const text = (x, max) => (typeof x === "string" ? x.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");

// Routes a staff request for one of the services. Kept apart from the Azure wrapper so it can be tested.
// handlers: { get(who), post(who, body), delete(who, body) }; role: "campadmin", "campmaster", "tradingpost" or "coordinator".
// Requiring JSON stops other sites posting with a signed-in user's cookie.
async function staffRoute(handlers, { method, action, principal: header, contentType, body }, role) {
  const who = principal(header);
  if (!camps(who, role).length) return fail(403, "Your account does not have access to this page.");
  if (method === "GET") return action ? fail(404, "Not found.") : handlers.get(who);
  if (!/^application\/json\b/i.test(contentType || "")) return fail(415, "Send JSON.");
  if (!action) return handlers.post(who, body);
  if (action === "delete" && handlers.delete) return handlers.delete(who, body);
  return fail(404, "Not found.");
}

module.exports = { accountOf, principal, manageable, manages, camps, has, roleNames, CAMP_IDS, reply, fail, text, staffRoute };
