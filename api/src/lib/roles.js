"use strict";
// Reads the header Static Web Apps adds for a signed-in user. Returns null unless it is a GitHub user.
//   campadmin    everything, including alerts
//   campmaster   their own campmaster listings
//   tradingpost  trading post hours at any camp
function principal(header) {
  try {
    const p = JSON.parse(Buffer.from(header, "base64").toString("utf8"));
    const roles = Array.isArray(p.userRoles) ? p.userRoles : [];
    if (p.identityProvider !== "github" || !p.userDetails) return null;
    return { user: String(p.userDetails).toLowerCase(), roles, admin: roles.includes("campadmin") };
  } catch (e) {
    return null;
  }
}
const can = (who, ...roles) => !!who && (who.admin || roles.some((r) => who.roles.includes(r)));
const reply = (status, body) => ({ status, body });
const fail = (status, error) => reply(status, { error });
const text = (x, max) => (typeof x === "string" ? x.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");

// Routes a staff request for one of the services below. Kept apart from the Azure wrapper so it can be tested.
// handlers: { get(who), post(who, body), delete(who, body) }. Requiring JSON stops other sites posting with a signed-in cookie.
async function staffRoute(handlers, { method, action, principal: header, contentType, body }, roles) {
  const who = principal(header);
  if (!can(who, ...roles)) return fail(403, "Sign-in required.");
  if (method === "GET") return action ? fail(404, "Not found.") : handlers.get(who);
  if (!/^application\/json\b/i.test(contentType || "")) return fail(415, "Send JSON.");
  if (!action) return handlers.post(who, body);
  if (action === "delete" && handlers.delete) return handlers.delete(who, body);
  return fail(404, "Not found.");
}

module.exports = { principal, can, reply, fail, text, staffRoute };
