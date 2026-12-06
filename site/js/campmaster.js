"use strict";
// The server decides what you may do; this page only reflects it.
let me = { user: "", admin: false, manage: [], post: [] }, records = [], saved = [], editing = null;
const manager = () => me.manage.includes(camp()); // admin of the camp being worked on
// The camp being worked on, from ?camp= or the picker.
const asked = new URLSearchParams(location.search).get("camp");
if ([...$("fCamp").options].some((o) => o.value === asked)) $("fCamp").value = asked;
const camp = () => $("fCamp").value;
function showCamp() {
  document.body.dataset.camp = camp();
  $("campLogo").src = camp() === "fasr" ? "/assets/logo.png" : "/assets/camps/" + camp() + ".png";
  $("campName").textContent = $("fCamp").selectedOptions[0].text;
  $("back").href = "/" + { fasr: "flamingarrow", shsr: "sandhill", cs: "soule", cojb: "brorein" }[camp()] + "/";
}
const here = () => records.filter((c) => c.camp === camp());

function say(id, text, ok) { const m = $(id); m.textContent = text; m.className = "msg" + (ok ? " ok" : ""); }

async function call(path, body) {
  const options = body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" };
  const r = await fetch("/api/staff/campmasters" + path, options);
  const data = await r.json().catch(() => null);
  if (!r.ok || !data) throw new Error((data && data.error) || "Something went wrong. Reload the page and sign in again.");
  return data;
}

function fill(c) {
  editing = c ? c.id : null;
  $("fName").value = c ? c.name : "";
  $("fPhone").value = c ? c.phone : "";
  $("fStart").value = (c && c.starts) || today();
  $("fExp").value = c ? c.expires : "";
  $("fOwner").value = c ? c.owner : "";
  $("formTitle").textContent = !manager() ? "Your listing" : c ? "Update " + c.name : "Add a campmaster";
}

function draw(data) {
  me = data.me;
  records = data.campmasters;
  saved = data.saved || [];
  $("who").textContent = "Signed in as " + me.user + (me.admin ? " (admin)" : me.manage.length ? " (camp admin)" : "");
  // Only the camps this account is set up for.
  [...$("fCamp").options].forEach((o) => { o.hidden = o.disabled = !me.post.includes(o.value); });
  if (!me.post.includes(camp())) $("fCamp").value = me.post[0];
  $("desk").hidden = false;
  drawCamp();
}

function drawCamp() {
  showCamp();
  const list = here();
  $("ownerField").hidden = !manager();
  $("bulkSection").hidden = !manager();
  $("cancel").hidden = !manager();
  drawSaved();
  $("listTitle").textContent = manager() ? "Everyone on file" : "On file for you";
  fill(manager() ? null : list[0]);
  $("list").replaceChildren(...list.map(card));
  if (!list.length) $("list").append(el("p", "", "Nothing on file for this camp yet."));
}

// Saved people for this camp: pick one to fill in the name, phone and GitHub name; the dates stay yours to set.
function drawSaved() {
  const mine = saved.filter((p) => p.camp === camp());
  $("savedField").hidden = !manager() || !mine.length;
  $("fSaved").replaceChildren(el("option", "", "Pick someone saved, then set the dates"), ...mine.map((p) => Object.assign(el("option", "", p.name + " · " + p.phone), { value: p.id })));
  $("forget").hidden = true;
}
$("fSaved").onchange = () => {
  const person = saved.find((p) => p.id === $("fSaved").value);
  $("forget").hidden = !person;
  if (!person) return;
  editing = null; // a new listing for this person, not a change to the one being edited
  $("fName").value = person.name;
  $("fPhone").value = person.phone;
  $("fOwner").value = person.owner || "";
  $("formTitle").textContent = "Add " + person.name;
  say("formMsg", "");
  ($("fExp").value ? $("save") : $("fExp")).focus();
};
$("forget").onclick = async () => {
  const person = saved.find((p) => p.id === $("fSaved").value);
  if (!person) return;
  if (!$("forget").dataset.sure) { $("forget").dataset.sure = "1"; $("forget").textContent = "Tap again to forget " + person.name; return; }
  delete $("forget").dataset.sure; $("forget").textContent = "Forget this person";
  try { draw(await call("/profile-delete", { id: person.id })); say("formMsg", "Forgot " + person.name + ". Their listings stay.", true); }
  catch (e) { say("formMsg", e.message); }
};

function card(c) {
  const box = el("div", "torn cm"), now = today();
  const state = c.expires < now ? "Expired" : (c.starts || "") > now ? "Scheduled" : "Showing";
  const when = el("div", "small", (c.starts ? nice(c.starts) + " – " : "Ends ") + nice(c.expires));
  when.append(el("span", state === "Expired" ? "tag old" : "tag", state));
  box.append(el("div", "name", c.name), telLink(c.phone), when);
  if (manager() && c.owner) box.append(el("div", "small", "GitHub: " + c.owner));
  const row = el("div", "row");
  const edit = el("button", "btn ghost", "Update"), remove = el("button", "btn danger", "Remove");
  edit.onclick = () => { fill(c); say("formMsg", ""); $("formTitle").scrollIntoView({ behavior: "smooth" }); };
  remove.onclick = async () => {
    if (!remove.dataset.sure) { remove.dataset.sure = "1"; remove.textContent = "Tap again to remove"; return; }
    try { draw(await call("/delete", { id: c.id })); say("formMsg", "Removed " + c.name + ".", true); }
    catch (e) { say("formMsg", e.message); }
  };
  row.append(edit, remove);
  box.append(row);
  return box;
}

// Format the number while typing, keeping the cursor after the same digit.
$("fPhone").addEventListener("input", (event) => {
  const box = event.target;
  const before = box.value.slice(0, box.selectionStart).replace(/\D/g, "").length;
  const atEnd = box.selectionStart === box.value.length;
  box.value = formatPhone(box.value);
  if (atEnd) return;
  let pos = 0;
  for (let seen = 0; pos < box.value.length && seen < before; pos++) if (/\d/.test(box.value[pos])) seen++;
  box.setSelectionRange(pos, pos);
});
$("cancel").onclick = () => { fill(null); say("formMsg", ""); };
$("save").onclick = async () => {
  $("save").disabled = true;
  try {
    const name = $("fName").value.trim();
    draw(await call("", { id: editing, camp: camp(), name, phone: $("fPhone").value, starts: $("fStart").value, expires: $("fExp").value, owner: $("fOwner").value.trim() }));
    say("formMsg", "Saved " + name + ".", true);
  } catch (e) { say("formMsg", e.message); }
  $("save").disabled = false;
};
$("bulkAdd").onclick = async () => {
  const fallbackStart = $("bulkStart").value, fallbackEnd = $("bulkExp").value;
  const entries = $("bulk").value.split("\n").map((s) => s.trim()).filter(Boolean).map((line) => {
    const [name = "", phone = "", starts = "", expires = "", owner = ""] = line.split(",").map((s) => s.trim());
    return { camp: camp(), name, phone, starts: starts || fallbackStart, expires: expires || fallbackEnd, owner };
  });
  $("bulkAdd").disabled = true;
  try {
    draw(await call("/bulk", { entries }));
    $("bulk").value = "";
    say("bulkMsg", "Added " + entries.length + ".", true);
  } catch (e) { say("bulkMsg", e.message); }
  $("bulkAdd").disabled = false;
};

$("fCamp").onchange = () => { drawCamp(); say("formMsg", ""); say("bulkMsg", ""); };
showCamp();
call("").then((d) => { draw(d); }).catch((e) => { $("who").textContent = ""; say("loadMsg", e.message); });
