"use strict";
// Hunt manager: scorecard of everyone playing, each player's answers with right/wrong marks, the answer key,
// and the questions with their right answers (change wording, options, links, scoring and the right answer, add
// questions, take them out). The right answers are the answer key that scores pick-one and pick-any questions.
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
    questionsTab();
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

  // ---- Questions: edit, add, take out ----
  const TYPES = { choice: "Pick one", multi: "Pick any", text: "Short answer", long: "Paragraph" };
  const picks = (t) => t === "choice" || t === "multi";
  // Same rule as the server: true when saved answers would be scored against the wrong options.
  const breaks = (old, q) => {
    if (old.type !== q.type) {
      const textual = (t) => t === "text" || t === "long";
      if (textual(old.type) && textual(q.type)) return false;
      if (old.type === "choice" && q.type === "multi") return q.options.length < old.options.length;
      return true;
    }
    return picks(q.type) && q.options.length < old.options.length;
  };
  const answeredBy = (id) => cur().players.filter((p) => p.answers[id] !== undefined).length;
  let editing = null; // { id } or { stop } while the editor is open

  function questionsTab() {
    const c = cur();
    let n = 0, missing = 0;
    $("qList").replaceChildren(...c.hunt.stops.map((s) => {
      const box = el("div", "torn kstop");
      box.dataset.stop = s.id;
      const head = el("div", "shead");
      const ht = el("div", "qtext");
      const h = el("h3", "", s.title);
      if (s.added) h.append(el("span", "tag", "Added"));
      else if (s.edited) h.append(el("span", "tag", "Edited"));
      ht.append(h);
      if (s.text) ht.append(el("p", "small sdir", s.text));
      const eb = el("button", "btn ghost", "Edit section");
      eb.type = "button";
      eb.onclick = () => stopEditor({ id: s.id }, head);
      head.append(ht, eb);
      box.append(head);
      for (const q of s.questions) {
        n++;
        const row = el("div", "qrow");
        row.dataset.id = q.id;
        const t = el("div", "qtext");
        t.append(el("div", "aq", n + ". " + q.q));
        const k = picks(q.type) ? [].concat(c.key[q.id] === undefined ? [] : c.key[q.id]) : [];
        if (picks(q.type)) {
          const ul = el("ul", "qopts");
          ul.append(...q.options.map((o, i) => {
            const li = el("li", !q.unscored && k.includes(i) ? "right" : "", o);
            if (li.className) li.prepend(el("span", "check", "✓ "));
            return li;
          }));
          t.append(ul);
        }
        const meta = el("div", "qmeta");
        meta.append(el("span", "tag", TYPES[q.type] || q.type));
        if (q.unscored) meta.append(el("span", "tag old", "Not scored"));
        else if (picks(q.type) && !k.length) { meta.append(el("span", "tag need", "No right answer yet")); missing++; }
        if (q.added) meta.append(el("span", "tag", "Added"));
        else if (q.edited) meta.append(el("span", "tag", "Edited"));
        if (q.link) meta.append(el("span", "small", "Link: " + q.link.label));
        t.append(meta);
        const b = el("button", "btn ghost", "Edit");
        b.type = "button";
        b.onclick = () => openEditor({ id: q.id }, row);
        row.append(t, b);
        box.append(row);
      }
      const add = el("p", "qadd");
      const ab = el("button", "btn ghost", "Add a question to " + s.title);
      ab.type = "button";
      ab.onclick = () => openEditor({ stop: s.id }, add);
      add.append(ab);
      box.append(add);
      return box;
    }));
    const addStop = el("p", "qadd");
    const asb = el("button", "btn", "Add a section");
    asb.type = "button";
    asb.onclick = () => stopEditor({}, addStop);
    addStop.append(asb);
    $("qList").append(addStop);
    if (window.paneCount) paneCount("qTab", missing); // scored questions with no right answer yet
    const gone = c.removed || [], goneStops = c.removedStops || [];
    $("qRemoved").hidden = !gone.length && !goneStops.length;
    $("qRemovedList").replaceChildren(...goneStops.map((r) => {
      const row = el("div", "qrow");
      const t = el("div", "qtext");
      t.append(el("div", "aq", "Section: " + r.title), el("div", "small", r.questions + (r.questions === 1 ? " question comes" : " questions come") + " back with it"));
      const b = el("button", "btn ghost", "Bring back");
      b.type = "button";
      b.onclick = () => change({ op: "restore", id: r.id }, "Section brought back with its questions.", "stop");
      row.append(t, b);
      return row;
    }), ...gone.map((r) => {
      const row = el("div", "qrow");
      const t = el("div", "qtext");
      t.append(el("div", "aq", r.q), el("div", "small", r.stopTitle + (r.replacedBy ? " · Earlier version, replaced by your edit" : "") + " · " + answeredBy(r.id) + " answered"));
      const b = el("button", "btn ghost", "Bring back");
      b.type = "button";
      b.onclick = () => change({ op: "restore", id: r.id }, "Brought back. Players see it again.");
      row.append(t, b);
      return row;
    }));
    editing = null;
  }

  // Closes any open editor and shows what it was covering.
  function closeEditors() {
    document.querySelectorAll(".qedit").forEach((x) => x.remove());
    document.querySelectorAll(".qrow, .qadd, .shead").forEach((x) => (x.hidden = false));
  }

  // Section (stop) editor: its name and directions; where a new one goes; take it out with its questions.
  function stopEditor(what, where) {
    closeEditors();
    editing = what;
    const c = cur();
    const old = what.id ? c.hunt.stops.find((s) => s.id === what.id) : null;
    const f = el("div", "qedit");
    f.append(el("h3", "", old ? "Edit section" : "New section"));
    const title = Object.assign(document.createElement("input"), { id: "sTitle", maxLength: 80, value: old ? old.title : "", placeholder: "Like: Trading Post" });
    const dir = Object.assign(document.createElement("textarea"), { id: "sText", maxLength: 1000, value: old ? old.text || "" : "", placeholder: "How to get there and what to look for" });
    const lab = (t, input) => Object.assign(el("label", "", t), { htmlFor: input.id });
    f.append(lab("Section name", title), title, lab("Directions (optional)", dir), dir);
    let after = null;
    if (!old) {
      after = Object.assign(document.createElement("select"), { id: "sAfter" });
      after.append(Object.assign(el("option", "", "At the start of the hunt"), { value: "" }), ...c.hunt.stops.map((s, i) => Object.assign(el("option", "", "After " + (i ? i + ". " : "") + s.title), { value: s.id })));
      after.value = c.hunt.stops.length ? c.hunt.stops[c.hunt.stops.length - 1].id : "";
      f.append(lab("Where in the hunt", after), after);
      f.append(el("p", "small", "After you add the section, use its Add a question button to fill it."));
    }
    const msg = el("p", "msg");
    msg.setAttribute("role", "status");
    const row = el("p", "actions");
    const save = el("button", "btn", old ? "Save section" : "Add section");
    save.type = "button";
    const cancel = el("button", "btn ghost", "Cancel");
    cancel.type = "button";
    cancel.onclick = () => { f.remove(); where.hidden = false; editing = null; };
    row.append(save, cancel);
    if (old) {
      const del = el("button", "btn danger", "Take section out");
      del.type = "button";
      const n = old.questions.length;
      del.onclick = () => {
        if (del.dataset.sure !== "1") { del.dataset.sure = "1"; del.textContent = n ? "Tap again: its " + n + (n === 1 ? " question goes" : " questions go") + " too" : "Tap again to take it out"; return; }
        change({ op: "remove", id: old.id }, "Section taken out. You can bring it back at the bottom of this tab.", "stop");
      };
      row.append(del);
    }
    f.append(row, msg);
    save.onclick = async () => {
      const body = { op: "save", stop: { title: title.value.trim(), text: dir.value.trim() } };
      if (old) body.id = old.id; else body.after = after.value || null;
      msg.textContent = "Saving…";
      save.disabled = true;
      try {
        const d = await send("stop", body);
        await load(true);
        $("qMsg").textContent = (old ? "Section saved." : "Section added. Add its questions with its Add a question button.") + " Players see it the next time the hunt loads.";
        $("qMsg").classList.add("ok");
        const box = document.querySelector('.kstop[data-stop="' + d.id + '"]');
        if (box) box.scrollIntoView({ block: "start" });
      } catch (e) { msg.textContent = e.message; save.disabled = false; }
    };
    where.hidden = true;
    where.after(f);
    title.focus();
  }

  function openEditor(what, where) {
    closeEditors();
    editing = what;
    const c = cur();
    const all = c.hunt.stops.flatMap((s) => s.questions.map((q) => ({ ...q, stop: s.id })));
    const old = what.id ? all.find((q) => q.id === what.id) : null;
    const stop = c.hunt.stops.find((s) => s.id === (old ? old.stop : what.stop));
    const f = el("div", "qedit");
    f.append(el("h3", "", old ? "Edit question" : "New question in " + stop.title));

    const lab = (text, input) => { const l = el("label", "", text); if (input.id) l.htmlFor = input.id; return l; };
    const qText = Object.assign(document.createElement("textarea"), { id: "eQ", maxLength: 600, value: old ? old.q : "" });
    const type = Object.assign(document.createElement("select"), { id: "eType" });
    type.append(...Object.entries(TYPES).map(([v, t]) => Object.assign(el("option", "", t), { value: v, selected: (old ? old.type : "choice") === v })));
    f.append(lab("Question", qText), qText, lab("Answer type", type), type);

    const optBox = el("div");
    const optList = el("div");
    const unscored = Object.assign(document.createElement("input"), { type: "checkbox", checked: !!(old && old.unscored && picks(old.type)) });
    // Each option has a "right answer" mark: a radio button for pick one, a checkbox for pick any.
    const oldKey = old && picks(old.type) ? [].concat(c.key[old.id] === undefined ? [] : c.key[old.id]) : [];
    const optLine = (v, right) => {
      const line = el("div", "optline");
      const mark = Object.assign(document.createElement("input"), { type: "checkbox", className: "right", checked: !!right });
      mark.name = "eRight";
      mark.setAttribute("aria-label", "Right answer");
      mark.title = "Right answer";
      mark.addEventListener("change", () => { if (type.value === "choice" && mark.checked) optList.querySelectorAll("input.right").forEach((x) => { if (x !== mark) x.checked = false; }); });
      const input = Object.assign(document.createElement("input"), { maxLength: 200, value: v || "", placeholder: "Answer option" });
      input.setAttribute("aria-label", "Answer option");
      input.addEventListener("input", warn);
      const x = el("button", "btn danger", "Remove");
      x.type = "button";
      x.onclick = () => { line.remove(); warn(); };
      if (type.value === "choice") mark.type = "radio";
      mark.hidden = unscored.checked;
      line.append(mark, input, x);
      return line;
    };
    optList.append(...(old && picks(old.type) ? old.options : ["", ""]).map((o, i) => optLine(o, oldKey.includes(i))));
    const rightNote = el("p", "small", "");
    const addOpt = el("button", "btn ghost", "Add an option");
    addOpt.type = "button";
    addOpt.onclick = () => { const l = optLine(""); optList.append(l); l.querySelector("input:not(.right)").focus(); warn(); };
    const unLab = el("label", "check");
    unLab.append(unscored, el("span", "", "Not scored (for questions with no right answer, like a survey)"));
    optBox.append(el("label", "", "Answer options"), rightNote, optList, addOpt, unLab);
    f.append(optBox);
    const writtenNote = el("p", "small", "Written answers are collected for you to read but never count toward points.");
    f.append(writtenNote);

    const linkLabel = Object.assign(document.createElement("input"), { id: "eLinkLabel", maxLength: 80, value: old && old.link ? old.link.label : "", placeholder: "Like: Council calendar" });
    const linkUrl = Object.assign(document.createElement("input"), { id: "eLinkUrl", type: "url", maxLength: 500, value: old && old.link ? old.link.url : "", placeholder: "https://…" });
    const lr = el("div", "linkrow");
    const l1 = el("div"), l2 = el("div");
    l1.append(lab("Link text (optional)", linkLabel), linkLabel);
    l2.append(lab("Link address (optional)", linkUrl), linkUrl);
    lr.append(l1, l2);
    f.append(lr);

    let after = null;
    if (!old) {
      after = Object.assign(document.createElement("select"), { id: "eAfter" });
      after.append(Object.assign(el("option", "", "At the start of this stop"), { value: "" }));
      let n = 0;
      for (const s of c.hunt.stops) for (const q of s.questions) { n++; if (s.id === stop.id) after.append(Object.assign(el("option", "", "After " + n + ". " + (q.q.length > 70 ? q.q.slice(0, 70) + "…" : q.q)), { value: q.id })); }
      after.value = stop.questions.length ? stop.questions[stop.questions.length - 1].id : "";
      f.append(lab("Where in the stop", after), after);
    }

    const warnBox = el("p", "warn");
    warnBox.hidden = true;
    f.append(warnBox);
    const msg = el("p", "msg");
    msg.setAttribute("role", "status");
    const row = el("p", "actions");
    const save = el("button", "btn", old ? "Save question" : "Add question");
    save.type = "button";
    const cancel = el("button", "btn ghost", "Cancel");
    cancel.type = "button";
    cancel.onclick = () => { f.remove(); where.hidden = false; editing = null; };
    row.append(save, cancel);
    if (old) {
      const del = el("button", "btn danger", "Take out of the hunt");
      del.type = "button";
      del.onclick = () => {
        if (del.dataset.sure !== "1") { del.dataset.sure = "1"; del.textContent = "Tap again to take it out"; return; }
        change({ op: "remove", id: old.id }, "Taken out. You can bring it back at the bottom of this tab.");
      };
      row.append(del);
    }
    f.append(row, msg);

    const read = () => {
      const q = { type: type.value, q: qText.value.trim() };
      if (picks(q.type)) {
        const lines = [...optList.querySelectorAll(".optline")].map((l) => ({ text: l.querySelector("input:not(.right)").value.trim(), right: l.querySelector("input.right").checked })).filter((l) => l.text);
        q.options = lines.map((l) => l.text);
        q.unscored = unscored.checked;
        const right = lines.map((l, i) => (l.right ? i : -1)).filter((i) => i >= 0);
        q.answer = q.unscored ? undefined : q.type === "choice" ? (right.length ? right[0] : null) : right;
      }
      if (linkUrl.value.trim()) q.link = { label: linkLabel.value.trim(), url: linkUrl.value.trim() };
      return q;
    };
    function warn() {
      if (!old) { warnBox.hidden = true; return; }
      const q = read();
      const used = answeredBy(old.id), keyed = c.key[old.id] !== undefined && !(picks(q.type) && !q.unscored); // a new right answer replaces the old one
      if ((used || keyed) && breaks(old, q)) {
        warnBox.textContent = "This change starts the question fresh" + (used ? ": the " + used + (used === 1 ? " answer" : " answers") + " already given" + (keyed ? " and its right answer" : "") : ": its right answer") + " stay with the old version, which you can bring back at the bottom of this tab.";
        warnBox.hidden = false;
      } else warnBox.hidden = true;
    }
    const shape = () => {
      const t = type.value;
      optBox.hidden = !picks(t);
      writtenNote.hidden = picks(t);
      if (picks(t) && !optList.children.length) optList.append(optLine(""), optLine(""));
      const marks = [...optList.querySelectorAll("input.right")];
      if (t === "choice") { let seen = false; marks.forEach((m) => { m.type = "radio"; if (m.checked && seen) m.checked = false; seen = seen || m.checked; }); }
      else marks.forEach((m) => (m.type = "checkbox"));
      marks.forEach((m) => (m.hidden = unscored.checked));
      rightNote.textContent = unscored.checked ? "" : t === "choice" ? "Tick the circle beside the right answer." : "Tick every right answer. Players have to pick exactly these to score.";
      warn();
    };
    type.addEventListener("change", shape);
    unscored.addEventListener("change", shape);
    shape();

    save.onclick = async () => {
      const question = read(), answer = question.answer;
      delete question.answer;
      const body = { op: "save", question };
      if (answer !== undefined) body.answer = answer;
      if (old) body.id = old.id;
      else { body.stop = stop.id; body.after = after.value || null; }
      msg.textContent = "Saving…";
      msg.classList.remove("ok");
      save.disabled = true;
      try {
        const d = await send("question", body);
        const needKey = picks(question.type) && !question.unscored && (answer === null || (Array.isArray(answer) && !answer.length));
        await load(true);
        say(old ? (d.replaced ? "Saved as a fresh question." : "Saved.") : "Question added.", needKey);
        const r = document.querySelector('.qrow[data-id="' + d.id + '"]');
        if (r) r.scrollIntoView({ block: "center" });
      } catch (e) { msg.textContent = e.message; save.disabled = false; }
    };

    where.hidden = true;
    where.after(f);
    qText.focus();
  }

  function say(text, needKey) {
    const m = $("qMsg");
    m.replaceChildren(el("span", "", text + " Players see it the next time the hunt loads."));
    if (needKey) m.append(" It has no right answer yet, so answers to it wait for you to mark them by hand.");
    m.classList.add("ok");
  }
  async function change(body, done, action) {
    try { await send(action || "question", body); await load(true); $("qMsg").textContent = done; $("qMsg").classList.add("ok"); }
    catch (e) { $("qMsg").textContent = e.message; $("qMsg").classList.remove("ok"); }
  }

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
  setInterval(() => { if (!document.hidden && !open && $("qTab").hidden) load(false); }, 60000);
})();
