"use strict";
// The server decides what you may do; this page only reflects it.
let me = { user: "", admin: false }, records = [], editing = null;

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
  $("fExp").value = c ? c.expires : "";
  $("fOwner").value = c ? c.owner : "";
  $("formTitle").textContent = !me.admin ? "Your listing" : c ? "Update " + c.name : "Add a campmaster";
}

function draw(data) {
  me = data.me;
  records = data.campmasters;
  $("who").textContent = "Signed in as " + me.user + (me.admin ? " (admin)" : "");
  $("ownerField").hidden = !me.admin;
  $("bulkSection").hidden = !me.admin;
  $("cancel").hidden = !me.admin;
  $("listTitle").textContent = me.admin ? "Everyone on file" : "On file for you";
  $("desk").hidden = false;
  fill(me.admin ? null : records[0]);
  $("list").replaceChildren(...records.map(card));
  if (!records.length) $("list").append(el("p", "", "Nothing on file yet."));
}

function card(c) {
  const box = el("div", "torn cm"), live = c.expires >= today();
  const when = el("div", "small", "Expires " + nice(c.expires));
  when.append(el("span", live ? "tag" : "tag old", live ? "Showing" : "Expired"));
  box.append(el("div", "name", c.name), telLink(c.phone), when);
  if (me.admin && c.owner) box.append(el("div", "small", "GitHub: " + c.owner));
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

$("cancel").onclick = () => { fill(null); say("formMsg", ""); };
$("save").onclick = async () => {
  $("save").disabled = true;
  try {
    const name = $("fName").value.trim();
    draw(await call("", { id: editing, name, phone: $("fPhone").value, expires: $("fExp").value, owner: $("fOwner").value.trim() }));
    say("formMsg", "Saved " + name + ".", true);
  } catch (e) { say("formMsg", e.message); }
  $("save").disabled = false;
};
$("bulkAdd").onclick = async () => {
  const fallback = $("bulkExp").value;
  const entries = $("bulk").value.split("\n").map((s) => s.trim()).filter(Boolean).map((line) => {
    const [name = "", phone = "", expires = "", owner = ""] = line.split(",").map((s) => s.trim());
    return { name, phone, expires: expires || fallback, owner };
  });
  $("bulkAdd").disabled = true;
  try {
    draw(await call("/bulk", { entries }));
    $("bulk").value = "";
    say("bulkMsg", "Added " + entries.length + ".", true);
  } catch (e) { say("bulkMsg", e.message); }
  $("bulkAdd").disabled = false;
};

call("").then((d) => { draw(d); }).catch((e) => { $("who").textContent = ""; say("loadMsg", e.message); });
