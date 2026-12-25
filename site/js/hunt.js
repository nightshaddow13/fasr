"use strict";
// Scavenger hunt player page. Start with a name (gets an easy secret key) or continue with name + key.
// Answers save to the server as they're entered; this device also remembers who's playing.
(() => {
  const camp = document.body.dataset.camp;
  const API = "/api/hunt/" + camp;
  const SAVED = "hunt-" + camp;
  let hunt = null, me = null, answers = {}, pending = {}, timer = 0;

  const post = (action, body) => fetch(API + "/" + action, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "Something went wrong. Try again."); return d; });
  const remember = (who) => { try { if (who) localStorage.setItem(SAVED, JSON.stringify(who)); else localStorage.removeItem(SAVED); } catch (e) { /* private mode: they keep the key themselves */ } };
  const recall = () => { try { return JSON.parse(localStorage.getItem(SAVED) || "null"); } catch (e) { return null; } };
  const say = (id, msg, ok) => { const m = $(id); m.textContent = msg; m.classList.toggle("ok", !!ok); };

  // A stop's list of helpful links (maps, the council pages), under a "Resources" heading.
  function resources(list) {
    const box = el("div", "resources");
    const row = el("p", "actions");
    row.append(...list.map((l) => Object.assign(el("a", "btn ghost", l.label), { href: l.url, target: "_blank", rel: "noopener" })));
    box.append(el("h3", "", "Resources"), row);
    return box;
  }

  const has = (v) => v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && !v.length);
  function progress() {
    const all = hunt.stops.flatMap((s) => s.questions);
    const done = all.filter((q) => has(answers[q.id])).length;
    $("bar").style.width = Math.round((done / all.length) * 100) + "%";
    $("progressText").textContent = done + " of " + all.length + " questions answered";
    for (const s of hunt.stops) {
      const n = s.questions.filter((q) => has(answers[q.id])).length;
      const tag = document.querySelector('[data-stop="' + s.id + '"] .count');
      if (tag) { tag.textContent = n + "/" + s.questions.length; tag.classList.toggle("all", n === s.questions.length); }
    }
  }

  // Saves after a short pause so typing doesn't send every letter.
  function queue(id, value) {
    answers[id] = value;
    pending[id] = value;
    progress();
    say("saveMsg", "Saving…");
    clearTimeout(timer);
    timer = setTimeout(flush, 700);
  }
  async function flush(extra) {
    const send = pending;
    pending = {};
    try {
      const d = await post("save", { name: me.name, key: me.key, answers: send, ...extra });
      me.finished = d.finished;
      say("saveMsg", "Saved " + new Date(d.saved).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }), true);
      return d;
    } catch (e) {
      Object.assign(pending, send, pending); // try these again with the next save
      say("saveMsg", e.message + " Your answers are kept on this page; they'll save when you're back online.");
      throw e;
    }
  }
  window.addEventListener("online", () => { if (Object.keys(pending).length) flush().catch(() => {}); });
  window.addEventListener("pagehide", () => {
    if (!me || !Object.keys(pending).length) return;
    navigator.sendBeacon && navigator.sendBeacon(API + "/save", new Blob([JSON.stringify({ name: me.name, key: me.key, answers: pending })], { type: "application/json" }));
  });

  function question(q, n) {
    const box = el("fieldset", "q");
    box.append(el("legend", "", n + ". " + q.q));
    if (q.link) box.append(Object.assign(el("a", "small", q.link.label), { href: q.link.url, target: "_blank", rel: "noopener" }));
    const name = "a-" + q.id;
    if (q.type === "choice" || q.type === "multi") {
      if (q.type === "multi") box.append(el("p", "small hint", "Pick all that apply."));
      q.options.forEach((o, i) => {
        const lab = el("label", "opt");
        const input = Object.assign(document.createElement("input"), { type: q.type === "choice" ? "radio" : "checkbox", name, value: i });
        const cur = answers[q.id];
        input.checked = q.type === "choice" ? cur === i : Array.isArray(cur) && cur.includes(i);
        input.addEventListener("change", () => {
          const picked = [...box.querySelectorAll("input:checked")].map((x) => Number(x.value));
          queue(q.id, q.type === "choice" ? picked[0] : picked);
        });
        lab.append(input, el("span", "", o));
        box.append(lab);
      });
      if (q.type === "choice") {
        const clear = el("button", "linklike small", "Clear answer");
        clear.type = "button";
        clear.onclick = () => { box.querySelectorAll("input").forEach((x) => (x.checked = false)); queue(q.id, null); };
        box.append(clear);
      }
    } else {
      const input = document.createElement(q.type === "long" ? "textarea" : "input");
      input.maxLength = q.type === "long" ? 2000 : 500;
      input.value = answers[q.id] || "";
      input.setAttribute("aria-label", "Answer");
      if (q.type === "long") input.rows = 3;
      input.addEventListener("input", () => queue(q.id, input.value));
      box.append(input);
    }
    return box;
  }

  function render() {
    $("join").hidden = true;
    $("play").hidden = false;
    $("pName").textContent = me.name + (me.unit ? " (" + me.unit + ")" : "");
    $("pKey").textContent = me.key;
    let n = 0;
    const saved = recall();
    $("stops").replaceChildren(...hunt.stops.map((s, i) => {
      const d = el("details", "fold stop");
      d.dataset.stop = s.id;
      const sum = el("summary"), h = el("h2"), title = el("span", "", (i ? i + ". " : "") + s.title);
      title.append(el("span", "count"));
      h.append(title);
      sum.append(h);
      d.append(sum);
      const card = el("div", "torn");
      card.append(el("p", "", s.text));
      if (s.note) {
        const note = el("p", "note small", s.note.text + " ");
        if (s.note.url) note.append(Object.assign(el("a", "", s.note.label), { href: s.note.url, target: "_blank", rel: "noopener" }));
        card.append(note);
      }
      if (s.resources && s.resources.length) card.append(resources(s.resources));
      s.questions.forEach((q) => card.append(question(q, ++n)));
      d.append(card);
      // When the last unanswered question in a stop is answered, move on to the next stop that still has questions.
      // Wait a moment after the last change so picking several checkboxes or fixing a typo doesn't jump away.
      let wait = 0, wasDone = stopDone(s);
      const later = () => { clearTimeout(wait); wait = setTimeout(() => { const done = stopDone(s); if (done && !wasDone) advance(s); wasDone = done; }, 1200); };
      card.addEventListener("change", later);
      card.addEventListener("input", () => clearTimeout(wait)); // still typing; a typed answer counts once the box is left ("change")
      d.addEventListener("toggle", () => { if (d.open) { const w = recall(); if (w) remember({ ...w, open: s.id }); } });
      if (saved && saved.open === s.id) d.open = true;
      return d;
    }));
    if (!document.querySelector(".stop[open]")) {
      const next = hunt.stops.find((s) => s.questions.some((q) => !has(answers[q.id]))) || hunt.stops[0];
      document.querySelector('[data-stop="' + next.id + '"]').open = true;
    }
    if (me.finished) say("finishMsg", "Marked finished. Nice work!", true);
    progress();
  }

  const stopDone = (s) => s.questions.every((q) => has(answers[q.id]));
  function advance(s) {
    const i = hunt.stops.indexOf(s);
    const next = hunt.stops.slice(i + 1).concat(hunt.stops.slice(0, i)).find((x) => !stopDone(x));
    const here = document.querySelector('[data-stop="' + s.id + '"]');
    if (!next) { here.open = false; $("finishBox").scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    const box = document.querySelector('[data-stop="' + next.id + '"]');
    here.open = false;
    box.open = true;
    box.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function begin(d) {
    me = { name: d.name, unit: d.unit, key: d.key, finished: d.finished };
    answers = d.answers || {};
    remember({ name: d.name, key: d.key });
    render();
  }

  $("startForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    say("startMsg", "Starting…", true);
    try { begin(await post("start", { name: $("sName").value, unit: $("sUnit").value })); $("keycard").scrollIntoView({ block: "start" }); }
    catch (err) { say("startMsg", err.message); }
  });
  $("resumeForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    say("resumeMsg", "Looking you up…", true);
    try { begin(await post("resume", { name: $("rName").value, key: $("rKey").value.trim() })); }
    catch (err) { say("resumeMsg", err.message); }
  });
  $("switch").addEventListener("click", async () => {
    if (Object.keys(pending).length) await flush().catch(() => {});
    remember(null);
    me = null; answers = {};
    $("play").hidden = true;
    $("join").hidden = false;
  });
  $("finish").addEventListener("click", async () => {
    clearTimeout(timer);
    try { await flush({ finish: true }); say("finishMsg", "Marked finished. Nice work!", true); }
    catch (err) { say("finishMsg", err.message); }
  });

  fetch(API, { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject())).then(async (h) => {
    hunt = h;
    $("intro").textContent = h.intro;
    const who = recall();
    if (who && who.key) {
      try { return begin(await post("resume", { name: who.name, key: who.key })); }
      catch (e) { remember(null); $("rName").value = who.name || ""; $("rKey").value = who.key; }
    }
    $("join").hidden = false;
  }).catch(() => { $("loadMsg").textContent = "The scavenger hunt couldn't load. Check your signal and refresh."; });
})();
