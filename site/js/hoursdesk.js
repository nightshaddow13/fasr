"use strict";
// Trading post hours desk: hours are posted per date. The server decides who may save; this page only reflects it.
const SLUG = { fasr: "flamingarrow", shsr: "sandhill", cs: "soule", cojb: "brorein" };
let records = [], allowed = [];
const specialRows = $("specialRows");
const asked = new URLSearchParams(location.search).get("camp");
if (SLUG[asked]) $("fCamp").value = asked;
const camp = () => $("fCamp").value;
const say = (id, text, ok) => { $("msg").textContent = text; $("msg").className = "msg" + (ok ? " ok" : ""); };

// One special day: a date, optional times (empty = closed), an optional note, and a remove button.
function specialRow(day) {
  const row = el("div", "special-row");
  const date = el("input"), open = el("input"), close = el("input"), note = el("input"), remove = el("button", "btn danger", "Remove");
  date.type = "date"; open.type = close.type = "time"; note.maxLength = 80; note.placeholder = "Note (optional)";
  date.value = (day && day.date) || ""; open.value = (day && day.open) || ""; close.value = (day && day.close) || ""; note.value = (day && day.note) || "";
  date.setAttribute("aria-label", "Date"); open.setAttribute("aria-label", "Opens"); close.setAttribute("aria-label", "Closes"); note.setAttribute("aria-label", "Note");
  remove.type = "button";
  remove.onclick = () => row.remove();
  const times = el("div", "special-times");
  times.append(open, close);
  row.append(date, times, note, remove);
  row.read = () => ({ date: date.value, open: open.value, close: close.value, note: note.value });
  return row;
}
$("addSpecial").onclick = () => specialRows.append(specialRow());

function show() {
  const record = records.find((r) => r.camp === camp());
  specialRows.replaceChildren(...((record && record.special) || []).map(specialRow));
  $("fNote").value = (record && record.note) || "";
  $("back").href = "/" + SLUG[camp()] + "/";
  say("msg", "");
}
async function call(body) {
  const r = await fetch("/api/staff/tradingpost", body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  const data = await r.json().catch(() => null);
  if (!r.ok || !data) throw new Error((data && data.error) || "Something went wrong. Reload the page and sign in again.");
  records = data.hours;
  allowed = data.camps;
}
$("fCamp").onchange = show;
$("save").onclick = async () => {
  $("save").disabled = true;
  try {
    const special = [...specialRows.children].map((r) => r.read()).filter((x) => x.date || x.open || x.close || x.note);
    await call({ camp: camp(), special, note: $("fNote").value });
    show();
    say("msg", "Saved.", true);
  } catch (e) { say("msg", e.message); }
  $("save").disabled = false;
};
call().then(() => {
  $("who").textContent = "";
  // Only the camps this account is set up for.
  [...$("fCamp").options].forEach((o) => { o.hidden = o.disabled = !allowed.includes(o.value); });
  if (!allowed.includes(camp())) $("fCamp").value = allowed[0];
  $("desk").hidden = false;
  show();
}).catch((e) => { $("loadMsg").textContent = e.message; $("who").textContent = ""; });
