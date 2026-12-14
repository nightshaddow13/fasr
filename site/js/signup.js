"use strict";
// Weekend sign-up on the campmaster desk: open weekends at the camp picked above, Primary and Secondary spots.
// The server checks every sign-up; this only shows what it sends back.
(function () {
  let data = null;
  const campNow = () => $("fCamp").value;
  const span = (a, b) => fmt(a, { weekday: "short", month: "short", day: "numeric" }) + (a === b ? "" : " – " + fmt(b, { weekday: "short", month: "short", day: "numeric", year: "numeric" }));
  const tell = (text, ok) => { $("signMsg").textContent = text; $("signMsg").className = "msg" + (ok ? " ok" : ""); };
  async function post(action, body) {
    const r = await fetch("/api/staff/schedule/" + action, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => null);
    if (!r.ok || !d) throw new Error((d && d.error) || "Something went wrong. Reload the page.");
    return d;
  }
  const programName = (id) => (data.programs.find(([p]) => p === id) || [id, id])[1];

  function card(w) {
    const box = el("div", "torn wk"), head = el("div", "wk-head");
    head.append(el("div", "name", span(w.start, w.end)));
    if (w.title) head.append(el("span", "tag", w.title));
    const youth = w.units.reduce((n, u) => n + u.youth, 0), adults = w.units.reduce((n, u) => n + u.adults, 0);
    head.append(el("div", "small", w.units.length ? w.units.length + (w.units.length === 1 ? " unit" : " units") + " · " + youth + " youth · " + adults + " adults" : "No units entered yet"));
    box.append(head);
    const mineAny = (w.primary && w.primary.mine) || (w.secondary && w.secondary.mine);
    const slots = el("div", "slots");
    for (const [slot, label] of [["primary", "Primary"], ["secondary", "Secondary"]]) {
      const cur = w[slot], s = el("div", "slot");
      s.append(el("div", "small strong", label));
      if (cur) {
        s.append(el("div", "", cur.mine ? "You" : cur.name));
        if (cur.phone && !cur.mine) s.append(telLink(cur.phone));
        if (cur.mine) {
          const drop = el("button", "btn ghost", "Drop this weekend");
          drop.type = "button";
          drop.onclick = async () => {
            if (!drop.dataset.sure) { drop.dataset.sure = "1"; drop.textContent = "Tap again to drop"; return; }
            try { show(await post("drop", { weekendId: w.id })); tell("Dropped. The spot is open again.", true); } catch (e) { tell(e.message); }
          };
          s.append(drop);
        }
      } else {
        s.append(el("div", "small open", "Open"));
        if (w.canSignUp && !mineAny) {
          const b = el("button", "btn", "Sign up as " + label);
          b.type = "button";
          b.onclick = async () => {
            b.disabled = true;
            try {
              show(await post("signup", { weekendId: w.id, slot, name: $("sName").value.trim(), phone: $("sPhone").value.trim() }));
              tell("You're the " + label + " campmaster for " + span(w.start, w.end) + ".", true);
            } catch (e) { tell(e.message); b.disabled = false; }
          };
          s.append(b);
        }
      }
      slots.append(s);
    }
    box.append(slots);
    if (w.units.length) {
      const ul = el("ul", "units");
      w.units.forEach((u) => {
        const li = el("li");
        li.append(el("b", "", u.type + " " + u.number), document.createTextNode(" · " + (u.campsite || "Campsite to come") + " · " + u.youth + " youth, " + u.adults + " adults"));
        const areas = Object.keys(u.programs || {}).map(programName);
        if (areas.length) li.append(el("div", "small", areas.join(" · ")));
        if (u.leader) li.append(el("div", "small", "Leader: " + u.leader + (u.phone ? " · " + u.phone : "") + (u.email ? " · " + u.email : "")));
        ul.append(li);
      });
      box.append(ul);
    }
    return box;
  }

  function show(d) {
    data = d;
    const c = campNow();
    if (!d.me.signup.includes(c)) { $("signup").hidden = true; return; }
    $("signup").hidden = false;
    $("meBox").hidden = !!d.me.profiles[c];
    const list = d.weekends.filter((w) => w.camp === c && w.end >= today());
    $("signList").replaceChildren(...list.map(card));
    if (!list.length) $("signList").append(el("p", "small", "No weekends need campmasters here yet."));
  }
  $("sPhone").addEventListener("blur", () => { if ($("sPhone").value) $("sPhone").value = formatPhone($("sPhone").value); });
  $("fCamp").addEventListener("change", () => { if (data) show(data); });
  fetch("/api/staff/schedule", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) show(d); }).catch(() => {});
})();
