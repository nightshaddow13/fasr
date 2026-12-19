"use strict";
// Campmaster sign-up: open weekends at the camp picked above, Primary and Secondary spots. A sign-up waits for the
// campmaster coordinator to approve it. The server checks every request; this only shows what it sends back.
(function () {
  let data = null;
  const PAGES = { fasr: "flamingarrow", shsr: "sandhill", cs: "soule", cojb: "brorein" };
  const asked = new URLSearchParams(location.search).get("camp");
  if ([...$("fCamp").options].some((o) => o.value === asked)) $("fCamp").value = asked;
  const campNow = () => $("fCamp").value;
  const span = (a, b) => fmt(a, { weekday: "short", month: "short", day: "numeric" }) + (a === b ? "" : " – " + fmt(b, { weekday: "short", month: "short", day: "numeric", year: "numeric" }));
  const tell = (text, ok) => { $("signMsg").textContent = text; $("signMsg").className = "msg" + (ok ? " ok" : ""); };
  function showCamp() {
    document.body.dataset.camp = campNow();
    $("campLogo").src = campNow() === "fasr" ? "/assets/logo.png" : "/assets/camps/" + campNow() + ".png";
    $("campName").textContent = $("fCamp").selectedOptions[0].text;
    $("back").href = "/" + PAGES[campNow()] + "/";
  }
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
    const t = w.totals, count = t.youth + " youth · " + t.adults + " adults · " + t.staff + " staff";
    head.append(el("div", "small", t.adjusted || w.units.length ? (w.units.length ? w.units.length + (w.units.length === 1 ? " unit · " : " units · ") : "") + "Expected " + count : "No units entered yet"));
    box.append(head);
    const mineAny = (w.primary && w.primary.mine) || (w.secondary && w.secondary.mine);
    const slots = el("div", "slots");
    for (const [slot, label] of [["primary", "Primary"], ["secondary", "Secondary"]]) {
      const cur = w[slot], s = el("div", "slot");
      s.append(el("div", "small strong", label));
      if (cur) {
        s.append(el("div", "", cur.mine ? "You" : cur.name));
        if (cur.pending) s.append(el("div", "small waiting", cur.mine ? "Waiting for the coordinator to approve" : "Waiting for approval"));
        else if (cur.phone && !cur.mine) s.append(telLink(cur.phone));
        if (cur.mine) {
          const drop = el("button", "btn ghost", cur.pending ? "Cancel sign-up" : "Drop this weekend");
          drop.type = "button";
          drop.onclick = async () => {
            if (!drop.dataset.sure) { drop.dataset.sure = "1"; drop.textContent = "Tap again to confirm"; return; }
            try { show(await post("drop", { weekendId: w.id })); tell("Done. The spot is open again.", true); } catch (e) { tell(e.message); }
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
              tell("Sent to the coordinator to approve: " + label + " campmaster for " + span(w.start, w.end) + ".", true);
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
        li.append(el("b", "", u.type === "Group" ? u.name : u.type + " " + u.number), document.createTextNode(" · " + (u.campsite || "Campsite to come") + " · " + u.youth + " youth, " + u.adults + " adults" + (u.staff ? ", " + u.staff + " staff" : "")));
        const areas = Object.keys(u.programs || {}).map(programName);
        if (areas.length) li.append(el("div", "small", areas.join(" · ")));
        if (u.leader) li.append(el("div", "small", "Primary leader: " + u.leader + (u.phone ? " · " + u.phone : "") + (u.email ? " · " + u.email : "")));
        if (u.leader2) li.append(el("div", "small", "Secondary leader: " + u.leader2 + (u.phone2 ? " · " + u.phone2 : "") + (u.email2 ? " · " + u.email2 : "")));
        ul.append(li);
      });
      box.append(ul);
    }
    return box;
  }

  function show(d) {
    data = d;
    $("who").textContent = "Signed in as " + d.me.user;
    if (!d.me.signup.length) { $("loadMsg").textContent = "Your account is not set up as a campmaster yet. Ask the campmaster coordinator."; return; }
    [...$("fCamp").options].forEach((o) => { o.hidden = o.disabled = !d.me.signup.includes(o.value); });
    if (!d.me.signup.includes(campNow())) $("fCamp").value = d.me.signup[0];
    showCamp();
    const c = campNow(), mine = d.me.profiles[c];
    $("signup").hidden = false;
    $("meBox").hidden = !!mine;
    const rule = d.rules[c], held = d.me.held[c] || 0;
    $("meLine").textContent = (mine ? "Signing up as " + mine.name + ", " + mine.phone + ". To change these, ask the coordinator. " : "") +
      "To give everyone a chance to volunteer, you can hold up to " + rule.limit + (rule.limit === 1 ? " weekend" : " weekends") + " at a time (you have " + held + ")." + (rule.soonDays ? " Weekends in the next " + rule.soonDays + " days don't count." : "");
    drawNotify();
    const list = d.weekends.filter((w) => w.camp === c && w.end >= today());
    $("signList").replaceChildren(...list.map(card));
    if (!list.length) $("signList").append(el("p", "small", "No weekends need campmasters here yet."));
  }
  // Shift alerts on this device.
  let device = null;
  const say = (t, ok) => { $("notifyMsg").textContent = t; $("notifyMsg").className = "msg" + (ok ? " ok" : ""); };
  async function drawNotify() {
    if (!data.push || !staffPush.supported) { $("nShifts").disabled = true; say(!data.push ? "Notifications aren't set up on the site yet." : "This browser can't get notifications. On an iPhone, add this site to your home screen first."); return; }
    if (!device) device = await staffPush.mine().catch(() => ({ coordinator: [], shifts: false }));
    $("nShifts").checked = !!device.shifts;
  }
  $("nShifts").addEventListener("change", async () => {
    const on = $("nShifts").checked;
    try {
      device = await staffPush.set({ coordinator: device ? device.coordinator : [], shifts: on });
      say(on ? "On. Alerts come here automatically during your approved shifts." : "Off.", true);
    } catch (e) { $("nShifts").checked = !on; say(e.message); }
  });
  $("sPhone").addEventListener("blur", () => { if ($("sPhone").value) $("sPhone").value = formatPhone($("sPhone").value); });
  $("fCamp").addEventListener("change", () => { history.replaceState(null, "", "?camp=" + campNow()); tell(""); if (data) show(data); });
  fetch("/api/staff/schedule", { cache: "no-store" })
    .then(async (r) => { const d = await r.json().catch(() => null); if (!r.ok || !d) throw new Error((d && d.error) || "Something went wrong. Reload the page and sign in again."); return d; })
    .then(show)
    .catch((e) => { $("loadMsg").textContent = e.message; });
})();
