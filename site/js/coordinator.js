"use strict";
// Campmaster schedule (coordinators): units coming to camp, the weekends they make, events that need campmasters,
// who is Primary and Secondary each weekend, and approving campmasters' sign-ups. The server decides what you may do; this page only reflects it.
let data = null, editing = null, editingPerson = null, multiSite = false;
// Groups (not Scouting units) have a name instead of a number.
function groupMode() {
  const g = $("uType").value === "Group";
  $("numberBox").hidden = g;
  $("nameBox").hidden = !g;
}
const asked = new URLSearchParams(location.search).get("camp");
if ([...$("fCamp").options].some((o) => o.value === asked)) $("fCamp").value = asked;
const camp = () => $("fCamp").value;
const PAGES = { fasr: "flamingarrow", shsr: "sandhill", cs: "soule", cojb: "brorein" };
function showCamp() {
  document.body.dataset.camp = camp();
  $("campLogo").src = camp() === "fasr" ? "/assets/logo.png" : "/assets/camps/" + camp() + ".png";
  $("campName").textContent = $("fCamp").selectedOptions[0].text;
  $("back").href = "/" + PAGES[camp()] + "/";
}
// "Troop 541", or a group's name; with where it's from underneath.
const unitLabel = (u) => (u.type === "Group" ? u.name : u.type + " " + u.number);
const unitFrom = (u) => [u.type === "Group" ? u.kind : u.council || (u.district ? u.district + " District" : ""), u.reservation ? "Reservation " + u.reservation : ""].filter(Boolean).join(" · ");
function say(id, text, ok) { const m = $(id); m.textContent = text; m.className = "msg" + (ok ? " ok" : ""); }
const range = (a, b) => (a === b ? fmt(a, { weekday: "short", month: "short", day: "numeric" }) : fmt(a, { weekday: "short", month: "short", day: "numeric" }) + " – " + fmt(b, { weekday: "short", month: "short", day: "numeric", year: "numeric" }));

async function call(path, body) {
  const options = body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" };
  const r = await fetch("/api/staff/schedule" + path, options);
  const d = await r.json().catch(() => null);
  if (!r.ok || !d) throw new Error((d && d.error) || "Something went wrong. Reload the page and sign in again.");
  return d;
}

// The form's program areas and buildings come from the server (the Unit Check-In form).
function buildForm() {
  $("uType").replaceChildren(...data.unitTypes.map((t) => Object.assign(el("option", "", t), { value: t })));
  $("programs").replaceChildren(...data.programs.map(([id, name]) => {
    const row = el("div", "prog"), tick = Object.assign(el("input"), { type: "checkbox", id: "p_" + id });
    const lab = Object.assign(el("label", "", name), { htmlFor: "p_" + id });
    const num = (who) => Object.assign(el("input"), { type: "number", min: 0, max: 999, id: "p_" + id + "_" + who, placeholder: who === "y" ? "Youth" : "Adults", disabled: true, ariaLabel: name + (who === "y" ? " youth" : " adults") });
    const y = num("y"), a = num("a");
    tick.onchange = () => { y.disabled = a.disabled = !tick.checked; if (tick.checked && !y.value) y.focus(); };
    row.append(tick, lab, y, a);
    return row;
  }));
  $("buildings").replaceChildren(...data.buildings.map(([id, name]) => {
    const lab = el("label", "bld"), tick = Object.assign(el("input"), { type: "checkbox", value: id });
    lab.append(tick, " " + name);
    return lab;
  }));
}

function fillUnit(u) {
  editing = u ? u.id : null;
  $("uType").value = u ? u.type : "Troop";
  $("uNumber").value = u ? u.number : "";
  $("uName").value = u ? u.name || "" : "";
  $("uFrom").textContent = u && u.reservation ? "From 247scouting: " + unitFrom(u) + ". Importing the report again replaces changes made here." : "";
  $("uFrom").hidden = !(u && u.reservation);
  groupMode();
  $("uArrive").value = u ? u.arrive : "";
  $("uDepart").value = u ? u.depart : "";
  multiSite = !!(u && u.campsite && u.campsite.includes(","));
  drawSites();
  $("uSite").value = u ? u.campsite : "";
  $("uSitePick").value = u && !multiSite ? u.campsite : "";
  $("uYouth").value = u ? u.youth : 0;
  $("uAdults").value = u ? u.adults : 0;
  $("uStaff").value = u ? u.staff || 0 : 0;
  $("uLeader").value = u ? u.leader : "";
  $("uPhone").value = u ? u.phone : "";
  $("uEmail").value = u ? u.email : "";
  $("uLeader2").value = u ? u.leader2 || "" : "";
  $("uPhone2").value = u ? u.phone2 || "" : "";
  $("uEmail2").value = u ? u.email2 || "" : "";
  $("uNotes").value = u ? u.notes : "";
  data.programs.forEach(([id]) => {
    const p = u && u.programs && u.programs[id], tick = $("p_" + id);
    tick.checked = !!p;
    $("p_" + id + "_y").value = p ? p.youth : "";
    $("p_" + id + "_a").value = p ? p.adult : "";
    $("p_" + id + "_y").disabled = $("p_" + id + "_a").disabled = !p;
  });
  $("buildings").querySelectorAll("input").forEach((b) => { b.checked = !!(u && u.buildings && u.buildings.includes(b.value)); });
  $("unitTitle").textContent = u ? "Update " + unitLabel(u) : "Add a unit";
  $("saveUnit").textContent = u ? "Save changes" : "Add unit";
}

function readUnit() {
  const programs = {};
  data.programs.forEach(([id]) => { if ($("p_" + id).checked) programs[id] = { youth: Number($("p_" + id + "_y").value || 0), adult: Number($("p_" + id + "_a").value || 0) }; });
  return {
    id: editing || undefined, camp: camp(), type: $("uType").value, number: $("uNumber").value.trim(), name: $("uName").value.trim(), arrive: $("uArrive").value, depart: $("uDepart").value,
    campsite: siteList() && !multiSite ? $("uSitePick").value : $("uSite").value.trim(), youth: Number($("uYouth").value || 0), adults: Number($("uAdults").value || 0), staff: Number($("uStaff").value || 0), leader: $("uLeader").value.trim(),
    phone: $("uPhone").value.trim(), email: $("uEmail").value.trim(), leader2: $("uLeader2").value.trim(), phone2: $("uPhone2").value.trim(), email2: $("uEmail2").value.trim(), programs, buildings: [...$("buildings").querySelectorAll("input:checked")].map((b) => b.value), notes: $("uNotes").value.trim(),
  };
}

// Camps with a campsite list pick from it; the others type it in.
const siteList = () => (data.campsiteList || {})[camp()] || null;
function drawSites() {
  const list = siteList();
  // An imported group can hold several campsites: then it's typed (comma separated) instead of picked.
  $("uSitePick").hidden = !list || multiSite;
  $("uSite").hidden = !!list && !multiSite;
  if (list) {
    const keep = $("uSitePick").value;
    $("uSitePick").replaceChildren(Object.assign(el("option", "", "Not assigned yet"), { value: "" }), ...list.map((n) => Object.assign(el("option", "", n), { value: n })));
    $("uSitePick").value = list.includes(keep) ? keep : "";
  }
}

// Campmasters the coordinator can assign: add, update, remove.
function fillPerson(p) {
  editingPerson = p ? p.id : null;
  $("pName").value = p ? p.name : "";
  $("pPhone").value = p ? p.phone : "";
  $("pOwner").value = p ? p.owner : "";
  $("personTitle").textContent = p ? "Update " + p.name : "Add a campmaster";
  $("savePerson").textContent = p ? "Save changes" : "Add campmaster";
}
function drawPeople() {
  const list = data.people.filter((p) => p.camp === camp());
  $("people").replaceChildren(...list.map((p) => {
    const box = el("div", "torn cm");
    box.append(el("div", "name", p.name), telLink(p.phone), el("div", "small", p.owner ? "Signs in as " + p.owner : "No sign-in account linked: assign them to weekends above"));
    const row = el("div", "row"), edit = el("button", "btn ghost", "Update"), remove = el("button", "btn danger", "Remove");
    edit.type = remove.type = "button";
    edit.onclick = () => { fillPerson(p); say("personMsg", ""); showPane("people-tab"); $("personTitle").scrollIntoView({ behavior: "smooth" }); };
    remove.onclick = async () => {
      if (!remove.dataset.sure) { remove.dataset.sure = "1"; remove.textContent = "Tap again to remove"; return; }
      try { draw(await call("/person-delete", { id: p.id })); say("personMsg", "Removed " + p.name + ". Weekends they're on keep their name until you change them.", true); } catch (e) { say("personMsg", e.message); }
    };
    row.append(edit, remove);
    box.append(row);
    return box;
  }));
  if (!list.length) $("people").append(el("p", "small", "No campmasters saved for this camp yet."));
}

const programName = (id) => (data.programs.find(([p]) => p === id) || [id, id])[1];
const buildingName = (id) => (data.buildings.find(([b]) => b === id) || [id, id])[1];

const headcount = (t) => t.youth + " youth · " + t.adults + " adults · " + t.staff + " staff";
// Expected attendance for the whole weekend (e.g. an event where not every unit is entered), or back to the units' totals.
function attendanceEditor(w) {
  const wrap = el("div", "attend"), open = el("button", "btn ghost", w.totals.adjusted ? "Change attendance" : "Adjust attendance");
  open.type = "button";
  const form = el("div", "attend-form");
  form.hidden = true;
  const field = (name, label) => { const d = el("div"), id = "a_" + w.id + "_" + name, i = Object.assign(el("input"), { type: "number", min: 0, max: 9999, id, value: w.totals[name] }); d.append(Object.assign(el("label", "", label), { htmlFor: id }), i); return [d, i]; };
  const [dy, y] = field("youth", "Youth"), [da, a] = field("adults", "Adults"), [ds, st] = field("staff", "Staff");
  const grid = el("div", "three"), row = el("div", "row"), save = el("button", "btn", "Save attendance"), back = el("button", "btn ghost", "Use unit totals");
  save.type = back.type = "button";
  back.hidden = !w.totals.adjusted;
  grid.append(dy, da, ds);
  row.append(save, back);
  form.append(el("p", "small", "Expected for the whole weekend. This replaces the total from the units entered."), grid, row);
  open.onclick = () => { form.hidden = !form.hidden; };
  save.onclick = async () => { try { draw(await call("/attendance", { weekendId: w.id, youth: Number(y.value || 0), adults: Number(a.value || 0), staff: Number(st.value || 0) })); } catch (e) { say("loadMsg", e.message); } };
  back.onclick = async () => { try { draw(await call("/attendance", { weekendId: w.id, clear: true })); } catch (e) { say("loadMsg", e.message); } };
  wrap.append(open, form);
  return wrap;
}

// One weekend: dates and event, the two campmaster spots, and its units.
function weekendCard(w) {
  const box = el("div", "torn wk");
  const head = el("div", "wk-head");
  head.append(el("div", "name", range(w.start, w.end)));
  if (w.title) head.append(el("span", "tag", w.title));
  if (w.end < today()) head.append(el("span", "tag old", "Past"));
  head.append(el("div", "small", w.units.length + (w.units.length === 1 ? " unit" : " units") + " · " + headcount(w.totals) + (w.totals.adjusted ? " (adjusted; units entered: " + headcount(w.totals.fromUnits) + ")" : "")));
  box.append(head, attendanceEditor(w));

  const slots = el("div", "slots");
  const people = data.people.filter((p) => p.camp === w.camp);
  for (const [slot, label] of [["primary", "Primary"], ["secondary", "Secondary"]]) {
    const cur = w[slot], wrap = el("div", "slot");
    if (cur && cur.pending) {
      // A campmaster signed up: approve it, or decline (which frees the spot).
      wrap.classList.add("pending");
      wrap.append(el("div", "small strong", label), el("div", "", cur.name), telLink(cur.phone), el("div", "small waiting", "Signed up, waiting for you to approve"));
      const row = el("div", "row"), yes = el("button", "btn", "Approve"), no = el("button", "btn danger", "Decline");
      yes.type = no.type = "button";
      yes.onclick = async () => { yes.disabled = true; try { draw(await call("/review", { weekendId: w.id, slot, approve: true })); } catch (e) { say("loadMsg", e.message); yes.disabled = false; } };
      no.onclick = async () => {
        if (!no.dataset.sure) { no.dataset.sure = "1"; no.textContent = "Tap again to decline"; return; }
        try { draw(await call("/review", { weekendId: w.id, slot, approve: false })); } catch (e) { say("loadMsg", e.message); }
      };
      row.append(yes, no);
      wrap.append(row);
      slots.append(wrap);
      continue;
    }
    const pick = el("select");
    pick.setAttribute("aria-label", label + " campmaster");
    pick.append(Object.assign(el("option", "", cur ? "— Clear —" : "Open: pick someone"), { value: "" }));
    people.forEach((p) => pick.append(Object.assign(el("option", "", p.name + " " + p.phone), { value: p.id })));
    const match = cur && people.find((p) => p.name === cur.name && p.phone === cur.phone);
    if (cur && !match) pick.prepend(Object.assign(el("option", "", cur.name + " " + cur.phone), { value: "__cur", selected: true }));
    pick.value = match ? match.id : cur ? "__cur" : "";
    pick.onchange = async () => {
      if (pick.value === "__cur") return;
      try { draw(await call("/assign", { weekendId: w.id, slot, personId: pick.value })); }
      catch (e) { say("loadMsg", e.message); draw(data); }
    };
    wrap.append(el("div", "small strong", label), cur ? telLink(cur.phone) : el("div", "small open", "Open"), pick);
    if (cur) wrap.insertBefore(el("div", "", cur.name), wrap.children[1]);
    slots.append(wrap);
  }
  box.append(slots);

  if (w.units.length) {
    const ul = el("ul", "units");
    w.units.forEach((u) => {
      const li = el("li");
      li.append(el("b", "", unitLabel(u)), document.createTextNode(" · " + (u.campsite || "No campsite yet") + " · " + range(u.arrive, u.depart) + (u.arriveTime ? " (arrives " + u.arriveTime + ")" : "") + " · " + u.youth + " youth, " + u.adults + " adults" + (u.staff ? ", " + u.staff + " staff" : "")));
      if (unitFrom(u)) li.append(el("div", "small muted", unitFrom(u)));
      const extra = [...Object.entries(u.programs || {}).map(([id, p]) => programName(id) + (p.youth || p.adult ? " (" + p.youth + "/" + p.adult + ")" : "")), ...(u.buildings || []).map(buildingName), ...(u.reserved || [])];
      if (extra.length) li.append(el("div", "small", extra.join(" · ")));
      li.append(el("div", "small", "Primary leader: " + u.leader + (u.phone ? " · " + u.phone : "") + (u.email ? " · " + u.email : "")));
      if (u.leader2) li.append(el("div", "small", "Secondary leader: " + u.leader2 + (u.phone2 ? " · " + u.phone2 : "") + (u.email2 ? " · " + u.email2 : "")));
      if (u.notes) li.append(el("div", "small", u.notes));
      const row = el("div", "row"), edit = el("button", "btn ghost", "Update"), remove = el("button", "btn danger", "Remove");
      edit.type = remove.type = "button";
      edit.onclick = () => { fillUnit(u); say("unitMsg", ""); showPane("unit-tab"); $("unitTitle").scrollIntoView({ behavior: "smooth" }); };
      remove.onclick = async () => {
        if (!remove.dataset.sure) { remove.dataset.sure = "1"; remove.textContent = "Tap again to remove"; return; }
        try { draw(await call("/unit-delete", { id: u.id })); } catch (e) { say("loadMsg", e.message); }
      };
      row.append(edit, remove);
      li.append(row);
      ul.append(li);
    });
    box.append(ul);
  } else {
    const row = el("div", "row"), remove = el("button", "btn danger", "Remove this weekend");
    remove.type = "button";
    remove.onclick = async () => {
      if (!remove.dataset.sure) { remove.dataset.sure = "1"; remove.textContent = "Tap again to remove"; return; }
      try { draw(await call("/weekend-delete", { id: w.id })); } catch (e) { say("loadMsg", e.message); }
    };
    box.append(el("p", "small", "No units entered yet."), row);
    row.append(remove);
  }
  return box;
}

// The camp's calendar: events that are still to come, each with a button to mark it as needing campmasters.
let eventsFor = "", feed = [];
async function drawEvents() {
  if (eventsFor !== camp()) {
    eventsFor = camp();
    $("events").replaceChildren(el("p", "small", "Loading the calendar…"));
    try {
      const r = await fetch("/api/events?camp=" + camp());
      const d = await r.json();
      const sids = new Set((d.council || []).map((e) => e.councilSid).filter(Boolean));
      feed = [...(d.council || []), ...(d.heartland || []).filter((e) => !e.councilSid || !sids.has(e.councilSid))].sort((a, b) => a.start.localeCompare(b.start));
    } catch (e) { feed = []; }
  }
  const upcoming = feed.filter((e) => e.end >= today());
  if (!upcoming.length) return void $("events").replaceChildren(el("p", "small", "No upcoming events on the calendar for this camp."));
  const added = new Set(data.weekends.map((w) => w.eventId).filter(Boolean));
  $("events").replaceChildren(...upcoming.map((e) => {
    const row = el("div", "ev");
    row.append(el("div", "", e.title), el("div", "small", range(e.start, e.end)));
    if (added.has(e.id)) {
      // Undo: the weekend goes unless units are booked for it (then it stays, without the event).
      const w = data.weekends.find((x) => x.eventId === e.id), side = el("div", "ev-done"), undo = el("button", "btn ghost", "Undo");
      undo.type = "button";
      undo.onclick = async () => {
        if (!undo.dataset.sure) {
          undo.dataset.sure = "1";
          undo.textContent = w && w.units.length ? "Tap again: keeps the weekend for its units" : w && (w.primary || w.secondary) ? "Tap again: removes the weekend and its sign-ups" : "Tap again to undo";
          return;
        }
        undo.disabled = true;
        try { draw(await call("/event-delete", { camp: camp(), eventId: e.id })); } catch (err) { say("loadMsg", err.message); undo.disabled = false; }
      };
      side.append(el("span", "tag", "Needs campmasters ✓"), undo);
      row.append(side);
    } else {
      const b = el("button", "btn", "Needs campmasters");
      b.type = "button";
      b.onclick = async () => { b.disabled = true; try { draw(await call("/event", { camp: camp(), eventId: e.id })); } catch (err) { say("loadMsg", err.message); b.disabled = false; } };
      row.append(b);
    }
    return row;
  }));
}

function draw(d) {
  data = d;
  $("who").textContent = "Signed in as " + d.me.user;
  [...$("fCamp").options].forEach((o) => { o.hidden = o.disabled = !d.me.coordinate.includes(o.value); });
  if (!d.me.coordinate.includes(camp())) $("fCamp").value = d.me.coordinate[0];
  if (!$("programs").children.length) { buildForm(); fillUnit(null); }
  showCamp();
  // The program areas and buildings on the form are Flaming Arrow's.
  $("programBox").hidden = $("buildingBox").hidden = camp() !== "fasr";
  $("sites").replaceChildren(...d.campsites.map((s) => Object.assign(el("option"), { value: s })));
  drawSites();
  drawPeople();
  const rule = d.rules[camp()];
  if (document.activeElement !== $("rLimit")) $("rLimit").value = rule.limit;
  if (document.activeElement !== $("rSoon")) $("rSoon").value = rule.soonDays;
  $("rulesNote").textContent = "Now: up to " + rule.limit + (rule.limit === 1 ? " weekend" : " weekends") + " each" + (rule.soonDays ? ", not counting weekends in the next " + rule.soonDays + " days" : "") + ". Waiting and approved sign-ups both count. Your own assignments aren't limited.";
  drawNotify();
  const list = d.weekends.filter((w) => w.camp === camp());
  $("weekends").replaceChildren(...list.map(weekendCard));
  const waiting = list.reduce((n, w) => n + ["primary", "secondary"].filter((s) => w[s] && w[s].pending).length, 0);
  if (waiting) $("weekends").prepend(el("p", "msg waiting-note", waiting + (waiting === 1 ? " sign-up is" : " sign-ups are") + " waiting for you to approve."));
  if (!list.length) $("weekends").append(el("p", "small", "No weekends yet. Add a unit or mark an event."));
  if (window.paneCount) paneCount("weekends-tab", waiting); // sign-ups waiting for approval
  $("desk").hidden = false;
  drawEvents();
}

$("unitForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const was = editing;
  try { draw(await call("/unit", readUnit())); fillUnit(null); say("unitMsg", was ? "Saved." : "Added. It's in the weekends above.", true); }
  catch (err) { say("unitMsg", err.message); }
});
$("clearUnit").onclick = () => { fillUnit(null); say("unitMsg", ""); };
$("personForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const was = editingPerson, name = $("pName").value.trim();
  try {
    draw(await call("/person", { id: editingPerson || undefined, camp: camp(), name, phone: $("pPhone").value.trim(), owner: $("pOwner").value.trim() }));
    fillPerson(null);
    say("personMsg", was ? "Saved." : name + " added. Pick them on any weekend above.", true);
  } catch (err) { say("personMsg", err.message); }
});
$("rulesForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try { draw(await call("/rules", { camp: camp(), limit: Number($("rLimit").value), soonDays: Number($("rSoon").value) })); say("rulesMsg", "Saved.", true); }
  catch (err) { say("rulesMsg", err.message); }
});
// Sign-up notices on this device, for the camp being worked on.
let device = null;
async function drawNotify() {
  $("nSignupsLabel").textContent = "Notify me on this device when a campmaster signs up at " + $("fCamp").selectedOptions[0].text;
  if (!data.push || !staffPush.supported) { $("nSignups").disabled = true; say("notifyMsg", !data.push ? "Notifications aren't set up on the site yet." : "This browser can't get notifications. On an iPhone, add this site to your home screen first."); return; }
  if (!device) device = await staffPush.mine().catch(() => ({ coordinator: [], shifts: false }));
  $("nSignups").checked = device.coordinator.includes(camp());
}
$("nSignups").addEventListener("change", async () => {
  const on = $("nSignups").checked, camps = new Set(device ? device.coordinator : []);
  on ? camps.add(camp()) : camps.delete(camp());
  try {
    device = await staffPush.set({ coordinator: [...camps], shifts: device ? device.shifts : false });
    say("notifyMsg", on ? "On. You'll get a notification here when someone signs up." : "Off for this camp.", true);
  } catch (e) { $("nSignups").checked = !on; say("notifyMsg", e.message); }
});

$("clearPerson").onclick = () => { fillPerson(null); say("personMsg", ""); };
$("pPhone").addEventListener("blur", () => { if ($("pPhone").value) $("pPhone").value = formatPhone($("pPhone").value); });
$("uArrive").addEventListener("change", () => { if (!$("uDepart").value || $("uDepart").value < $("uArrive").value) $("uDepart").value = addDays($("uArrive").value, 2); });
$("uPhone").addEventListener("blur", () => { if ($("uPhone").value) $("uPhone").value = formatPhone($("uPhone").value); });
$("fCamp").addEventListener("change", () => { history.replaceState(null, "", "?camp=" + camp()); fillUnit(null); fillPerson(null); draw(data); });

call("").then((d) => {
  if (!d.me.coordinate.length) return void say("loadMsg", "Your account is not set up to coordinate a camp. Ask the site admin for the coordinator role.");
  draw(d);
}).catch((e) => say("loadMsg", e.message));

// ---------- Import from the 247scouting Ranger - Attending report ----------
let importCsv = "", importChanges = [];
const excluded = new Set(); // reservation numbers unticked in the preview
function countImport() {
  const n = importChanges.filter((code) => !excluded.has(code)).length, off = importChanges.length - n;
  $("iApply").disabled = !n;
  $("iApply").textContent = n ? "Import " + n + " change" + (n === 1 ? "" : "s") + (off ? " (" + off + " left out)" : "") : importChanges.length ? "Everything is left out" : "Nothing to change";
}
async function previewImport() {
  if (!importCsv) return;
  $("iApply").disabled = true;
  say("importMsg", "Reading the report…", true);
  try {
    const { preview: p } = await call("/import", { camp: camp(), csv: importCsv, from: $("iFrom").value || undefined, to: $("iTo").value || undefined });
    if (!$("iFrom").value) $("iFrom").value = p.from;
    if (!$("iTo").value) $("iTo").value = p.to;
    const box = $("iPreview");
    box.hidden = false;
    const group = (title, list, cls, line) => {
      if (!list.length) return null;
      const d = el("details", "ip-group " + cls);
      d.open = cls === "rem" || (cls !== "skip" && list.length <= 5);
      d.append(el("summary", "", title + " (" + list.length + ")"));
      const ul = el("ul", cls === "skip" ? "" : "ip-pick");
      list.forEach((x) => {
        const li = el("li");
        if (cls === "skip" || !x.reservation) { li.append(line(x)); ul.append(li); return; }
        // Untick to leave this one out of the import (it stays as it is now, and is offered again next time).
        const lab = el("label", "ip-item"), tick = Object.assign(el("input"), { type: "checkbox", checked: !excluded.has(x.reservation) });
        tick.setAttribute("aria-label", "Include " + x.name);
        tick.onchange = () => { if (tick.checked) excluded.delete(x.reservation); else excluded.add(x.reservation); li.classList.toggle("out", !tick.checked); countImport(); };
        li.classList.toggle("out", excluded.has(x.reservation));
        lab.append(tick, el("span", "", line(x)));
        li.append(lab);
        ul.append(li);
      });
      d.append(ul);
      return d;
    };
    const when = (x) => range(x.arrive, x.depart) + (x.campsite ? " · " + x.campsite : "");
    const parts = [
      group("New", p.add, "add", (x) => x.name + " · " + when(x)),
      group("Updated", p.update, "upd", (x) => x.name + " · " + when(x) + (x.was ? " · matches " + x.was : "")),
      group("Removed: no longer reserved", p.remove, "rem", (x) => x.name + " · " + when(x) + " · reservation " + x.reservation),
      group("Skipped", p.skipped, "skip", (x) => x.name + " · " + x.reason),
    ].filter(Boolean);
    importChanges = [...p.add, ...p.update, ...p.remove].map((x) => x.reservation);
    const tip = importChanges.length ? [el("p", "small", "Untick any change to leave it out of this import. That unit stays as it is, and the change is offered again next time.")] : [];
    box.replaceChildren(el("p", "small", "Between " + range(p.from, p.to) + ": " + [p.add.length + " new", p.update.length + " updated", p.unchanged + " unchanged", p.remove.length + " removed"].join(", ") + "."), ...tip, ...parts);
    countImport();
    say("importMsg", "");
  } catch (e) { $("iPreview").hidden = true; say("importMsg", e.message); }
}
$("iFile").addEventListener("change", async () => {
  const f = $("iFile").files[0];
  importCsv = "";
  excluded.clear();
  $("iFrom").value = $("iTo").value = "";
  if (!f) return;
  if (f.size > 2000000) { say("importMsg", "That file is too big. Export a shorter date range."); return; }
  importCsv = await f.text();
  previewImport();
});
$("iFrom").addEventListener("change", previewImport);
$("iTo").addEventListener("change", previewImport);
$("iApply").addEventListener("click", async () => {
  $("iApply").disabled = true;
  say("importMsg", "Importing…", true);
  try {
    const d = await call("/import", { camp: camp(), csv: importCsv, from: $("iFrom").value, to: $("iTo").value, apply: true, exclude: [...excluded] });
    const n = d.imported;
    draw(d);
    say("importMsg", "Done: " + n.added + " added, " + n.updated + " updated, " + n.removed + " removed" + (n.excluded ? ", " + n.excluded + " left out" : "") + ". They're on the Weekends tab.", true);
    excluded.clear();
    $("iPreview").hidden = true;
    importCsv = "";
    $("iFile").value = "";
  } catch (e) { say("importMsg", e.message); $("iApply").disabled = false; }
});
$("uType").addEventListener("change", groupMode);
$("fCamp").addEventListener("change", () => { importCsv = ""; excluded.clear(); $("iFile").value = ""; $("iPreview").hidden = true; $("iApply").disabled = true; say("importMsg", ""); });
