"use strict";
// Alert desk (campadmin). The server decides who may send; this page only reflects it.
const NAMES = { all: "All camps", fasr: "Flaming Arrow", shsr: "Sand Hill", cs: "Soule", cojb: "Brorein" };
const say = (text, ok) => { $("msg").textContent = text; $("msg").className = "msg" + (ok ? " ok" : ""); };
const at = (iso) => new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
async function call(path, body) {
  const r = await fetch("/api/staff/alerts" + path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  const data = await r.json().catch(() => null);
  if (!r.ok || !data) throw new Error((data && data.error) || "Something went wrong. Reload the page and sign in again.");
  return data;
}
function draw(data) {
  // Only the camps this account may send to ("All camps" is for council admins).
  [...$("fCamp").options].forEach((o) => { o.hidden = o.disabled = o.value === "all" ? !data.me.admin : !data.me.camps.includes(o.value); });
  if ($("fCamp").selectedOptions[0].disabled) $("fCamp").value = data.me.admin ? "all" : data.me.camps[0];
  $("desk").hidden = false;
  $("who").textContent = "";
  $("fPush").disabled = !data.pushReady;
  if (!data.pushReady) $("fPush").checked = false;
  $("pushNote").textContent = data.pushReady ? data.subscribers + " phone" + (data.subscribers === 1 ? "" : "s") + " signed up for notifications." : "Phone notifications are not set up yet (see docs/SETUP.md). Alerts still show on the site.";
  const now = Date.now();
  const cards = data.alerts.map((a) => {
    const live = Date.parse(a.expires) > now, box = el("div", "torn cm");
    const when = el("div", "small", NAMES[a.camp] + " · " + at(a.created) + " · ends " + at(a.expires));
    when.append(el("span", live ? (a.level === "warning" ? "tag warn" : "tag") : "tag old", live ? "Showing" : "Ended"));
    box.append(el("div", "name", a.message), when);
    if (a.push) box.append(el("div", "small", a.push.skipped ? a.push.skipped : "Notified " + a.push.sent + " phone" + (a.push.sent === 1 ? "" : "s") + (a.push.failed ? " (" + a.push.failed + " failed)" : "")));
    const remove = el("button", "btn danger", live ? "End now" : "Delete");
    remove.onclick = async () => {
      if (!remove.dataset.sure) { remove.dataset.sure = "1"; remove.textContent = "Tap again to confirm"; return; }
      try { draw(await call("/delete", { id: a.id })); say("Removed.", true); } catch (e) { say(e.message); }
    };
    const row = el("div", "row"); row.append(remove); box.append(row);
    return box;
  });
  $("list").replaceChildren(...(cards.length ? cards : [el("p", "", "No alerts yet.")]));
  if (window.paneCount) paneCount("recent-tab", data.alerts.filter((a) => Date.parse(a.expires) > now).length); // alerts showing now
}
$("fMessage").addEventListener("input", () => { $("count").textContent = $("fMessage").value.length + "/240"; });
$("send").onclick = async () => {
  const camp = $("fCamp").value, push = $("fPush").checked;
  // Two taps, because an alert goes out to people right away.
  if (!$("send").dataset.sure) { $("send").dataset.sure = "1"; $("send").textContent = "Tap again to send" + (push ? " and notify phones" : "") + " (" + NAMES[camp] + ")"; return; }
  $("send").disabled = true;
  try {
    draw(await call("", { camp, level: $("fLevel").value, hours: Number($("fHours").value), message: $("fMessage").value, push }));
    $("fMessage").value = ""; $("count").textContent = "";
    say("Alert sent.", true);
  } catch (e) { say(e.message); }
  delete $("send").dataset.sure; $("send").textContent = "Send alert"; $("send").disabled = false;
};
$("fCamp").onchange = $("fPush").onchange = () => { delete $("send").dataset.sure; $("send").textContent = "Send alert"; };
call("").then(draw).catch((e) => { $("who").textContent = ""; $("loadMsg").textContent = e.message; });
