"use strict";
// Hunt manager: scorecard of everyone playing, each player's answers with right/wrong marks, and the answer key.
// The server checks every request; this only shows what it sends back.
(() => {
  const NAMES = { fasr: "Flaming Arrow Scout Reservation", shsr: "Sand Hill Scout Reservation", cs: "Camp Soule", cojb: "Camp Owen J. Brorein" };
  let data = null, camp = "", open = "";
  const cur = () => data.camps.find((c) => c.camp === camp);
  const qs = (hunt) => hunt.stops.flatMap((s) => s.questions.map((q) => ({ ...q, stop: s.title })));
  const send = (action, body) => fetch("/api/staff/hunt/" + action, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ camp, ...body }) })
    .then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "Something went wrong."); return d; });
  const when = (iso) => (iso ? new Date(iso).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "");
  const shown = (q, v) => (v === undefined ? "" : q.type === "choice" ? q.options[v] : q.type === "multi" ? v.map((i) => q.options[i]).join("; ") : v);

  async function load(keepOpen) {
    const r = await fetch("/api/staff/hunt", { cache: "no-store" }).catch(() => null);
    const d = r && (await r.json().catch(() => null));
    if (!r || !r.ok) { $("loadMsg").textContent = (d && d.error) || "Couldn't load the scorecard. Refresh to try again."; $("who").textContent = ""; return; }
    data = d;
    if (!data.camps.length) { $("loadMsg").textContent = "None of your camps have a scavenger hunt yet."; $("who").textContent = ""; return; }
    if (!data.camps.some((c) => c.camp === camp)) camp = data.camps[0].camp;
    $("campPick").hidden = data.camps.length < 2;
    $("fCamp").replaceChildren(...data.camps.map((c) => Object.assign(el("option", "", NAMES[c.camp] || c.camp), { value: c.camp, selected: c.camp === camp })));
    $("who").textContent = cur().hunt.title + " · updated " + when(new Date().toISOString());
    $("desk").hidden = false;
    board();
    keyForm();
    if (keepOpen && open) detail(open); else close();
  }

  function board() {
    const c = cur(), ps = c.players;
    const total = ps[0] ? ps[0].score.total : qs(c.hunt).filter((q) => !q.unscored).length;
    const stat = (n, label) => { const d = el("div", "stat"); d.append(el("b", "", String(n)), el("span", "", label)); return d; };
    $("stats").replaceChildren(
      stat(ps.length, "playing"),
      stat(ps.filter((p) => p.finished).length, "finished"),
      stat(ps.reduce((n, p) => n + p.score.unmarked, 0), "answers to mark"),
      stat(total, "points possible"));
    $("empty").hidden = !!ps.length;
    if (window.paneCount) paneCount("scores-tab", ps.reduce((n, p) => n + p.score.unmarked, 0)); // answers to mark
    let rank = 0, last = null;
    $("rows").replaceChildren(...ps.map((p, i) => {
      if (p.score.right !== last) { rank = i + 1; last = p.score.right; }
      const tr = el("tr");
      if (p.finished) tr.className = "done";
      const who = el("td");
      who.append(el("b", "", p.name), el("div", "small", [p.unit, p.finished ? "Finished" : ""].filter(Boolean).join(" · ")));
      const score = el("td", "score");
      score.append(el("b", "", p.score.right + " / " + p.score.total), el("div", "small", p.score.answered + " of " + p.score.questions + " answered"));
      const todo = el("td", p.score.unmarked ? "todo" : "small", p.score.unmarked ? String(p.score.unmarked) : "none");
      const stops = el("td");
      const strip = el("div", "stopstrip");
      p.score.stops.forEach((s, j) => {
        const cell = el("span", s.done === s.of ? "full" : s.done ? "part" : "");
        cell.title = c.hunt.stops[j].title + ": " + s.done + " of " + s.of;
        strip.append(cell);
      });
      stops.append(strip);
      const go = el("td");
      const b = el("button", "btn ghost", "Answers");
      b.type = "button";
      b.onclick = () => detail(p.key);
      go.append(b);
      tr.append(el("td", "rank", String(rank)), who, score, todo, stops, el("td", "small", when(p.updated)), go);
      return tr;
    }));
  }

  function detail(key) {
    const c = cur(), p = c.players.find((x) => x.key === key);
    if (!p) return close();
    open = key;
    $("detail").hidden = false;
    $("dTitle").textContent = p.name + ": " + p.score.right + " / " + p.score.total;
    $("dMeta").textContent = [p.unit, "Key " + p.key, "Started " + when(p.started), "Last saved " + when(p.updated), p.finished ? "Finished " + when(p.finished) : "Not finished"].filter(Boolean).join(" · ");
    $("dMsg").textContent = "";
    let n = 0;
    $("dAnswers").replaceChildren(...c.hunt.stops.map((s) => {
      const box = el("div", "torn dstop");
      box.append(el("h3", "", s.title));
      for (const q of s.questions) {
        n++;
        const v = p.answers[q.id], m = p.score.marks[q.id];
        const row = el("div", "arow " + (q.unscored ? "info" : m === true ? "right" : m === false ? "wrong" : v === undefined ? "blank" : "unmarked"));
        row.append(el("div", "aq", n + ". " + q.q));
        row.append(el("div", "aa", v === undefined ? "No answer" : shown(q, v)));
        if (!q.unscored && v !== undefined) {
          const tools = el("div", "atools");
          const hand = p.grades[q.id];
          tools.append(el("span", "small", m === true ? (hand === true ? "Right (marked)" : "Right") : m === false ? (hand === false ? "Wrong (marked)" : "Wrong") : "Needs marking"));
          const btn = (label, ok, cls) => { const b = el("button", "btn " + cls, label); b.type = "button"; b.onclick = () => grade(p.key, q.id, ok); return b; };
          tools.append(btn("Right", true, "ok"), btn("Wrong", false, "danger"));
          if (hand === true || hand === false) tools.append(btn("Undo mark", null, "ghost"));
          row.append(tools);
        }
        box.append(row);
      }
      return box;
    }));
    $("detail").scrollIntoView({ block: "start" });
  }
  function close() { open = ""; $("detail").hidden = true; }

  async function grade(key, id, ok) {
    try { await send("grade", { key, id, ok }); await load(true); }
    catch (e) { $("dMsg").textContent = e.message; }
  }

  function keyForm() {
    const c = cur();
    let n = 0;
    $("keyForm").replaceChildren(...c.hunt.stops.map((s) => {
      const box = el("div", "torn kstop");
      box.append(el("h3", "", s.title));
      for (const q of s.questions) {
        n++;
        const f = el("div", "kq");
        f.dataset.id = q.id;
        f.dataset.type = q.type;
        f.append(el("div", "aq", n + ". " + q.q + (q.unscored ? " (not scored)" : "")));
        const k = c.key[q.id];
        if (q.unscored) { box.append(f); continue; }
        if (q.type === "choice") {
          const sel = document.createElement("select");
          sel.append(Object.assign(el("option", "", "No key yet"), { value: "" }), ...q.options.map((o, i) => Object.assign(el("option", "", o), { value: i, selected: k === i })));
          sel.setAttribute("aria-label", "Correct answer");
          f.append(sel);
        } else if (q.type === "multi") {
          q.options.forEach((o, i) => {
            const lab = el("label", "opt");
            const cb = Object.assign(document.createElement("input"), { type: "checkbox", value: i, checked: Array.isArray(k) && k.includes(i) });
            lab.append(cb, el("span", "", o));
            f.append(lab);
          });
        } else {
          const input = Object.assign(document.createElement("input"), { value: Array.isArray(k) ? k.join(", ") : "", placeholder: "Accepted answers, separated by commas" });
          input.setAttribute("aria-label", "Accepted answers");
          f.append(input);
        }
        box.append(f);
      }
      return box;
    }));
  }

  $("keySave").addEventListener("click", async () => {
    const answers = {};
    document.querySelectorAll("#keyForm .kq").forEach((f) => {
      const t = f.dataset.type, id = f.dataset.id;
      if (t === "choice") { const v = f.querySelector("select"); if (v) answers[id] = v.value === "" ? null : Number(v.value); }
      else if (t === "multi") answers[id] = [...f.querySelectorAll("input:checked")].map((x) => Number(x.value));
      else { const v = f.querySelector("input"); if (v) answers[id] = v.value; }
    });
    $("keyMsg").textContent = "Saving…";
    try { await send("key", { answers }); $("keyMsg").textContent = "Answer key saved. Scores are updated."; $("keyMsg").classList.add("ok"); await load(true); }
    catch (e) { $("keyMsg").textContent = e.message; $("keyMsg").classList.remove("ok"); }
  });
  $("dClose").addEventListener("click", () => { close(); $("rows").scrollIntoView({ block: "center" }); });
  $("dDelete").addEventListener("click", async () => {
    const p = cur().players.find((x) => x.key === open);
    if (!p) return;
    const b = $("dDelete");
    if (b.dataset.sure !== p.key) { b.dataset.sure = p.key; b.textContent = "Tap again to remove " + p.name; return; }
    b.dataset.sure = ""; b.textContent = "Remove this player";
    try { await send("delete", { key: p.key }); await load(false); }
    catch (e) { $("dMsg").textContent = e.message; }
  });
  $("refresh").addEventListener("click", () => load(true));
  $("fCamp").addEventListener("change", () => { camp = $("fCamp").value; close(); load(false); });
  $("csv").addEventListener("click", () => {
    const c = cur(), all = qs(c.hunt);
    const cell = (v) => '"' + String(v === undefined || v === null ? "" : v).replace(/"/g, '""') + '"';
    const lines = [["Rank", "Name", "Unit", "Score", "Possible", "Answered", "To mark", "Finished", "Last saved", "Key", ...all.map((q, i) => i + 1 + ". " + q.q)].map(cell).join(",")];
    c.players.forEach((p, i) => lines.push([i + 1, p.name, p.unit, p.score.right, p.score.total, p.score.answered, p.score.unmarked, p.finished || "", p.updated, p.key, ...all.map((q) => shown(q, p.answers[q.id]))].map(cell).join(",")));
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/csv" })), download: "scavenger-hunt-scores-" + c.camp + "-" + today() + ".csv" });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  load(false);
  setInterval(() => { if (!document.hidden && !open && $("keyFold").hidden) load(false); }, 60000);
})();
