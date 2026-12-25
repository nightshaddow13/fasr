"use strict";
// TV slideshow manager: add and remove pictures, put them in order, captions and dates, seconds per picture.
// The server checks every request (lib/slides.js); this only shows what it sends back. Nothing here is saved
// until Save changes, except adding and removing a picture, which take effect right away.
(() => {
  const NAMES = { fasr: "Flaming Arrow Scout Reservation", shsr: "Sand Hill Scout Reservation", cs: "Camp Soule", cojb: "Camp Owen J. Brorein" };
  const TV_W = 1920, TV_H = 1080; // pictures are shrunk to fit this before upload
  let data = null, camp = new URLSearchParams(location.search).get("camp") || "", slides = [], dirty = false;
  const cur = () => data.camps.find((c) => c.camp === camp);
  const say = (id, t, ok) => { $(id).textContent = t || ""; $(id).classList.toggle("ok", !!ok); };
  const send = (action, body) => fetch("/api/staff/slides/" + action, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ camp, ...body }) })
    .then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "Something went wrong. Try again."); return d; });
  const when = (iso) => (iso ? new Date(iso).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "");
  const touch = () => { dirty = true; say("saveMsg", "You have changes that aren't saved yet."); };

  async function load() {
    const r = await fetch("/api/staff/slides", { cache: "no-store" }).catch(() => null);
    const d = r && (await r.json().catch(() => null));
    if (!r || !r.ok) { say("loadMsg", (d && d.error) || "Couldn't load the slideshow. Refresh to try again."); $("who").textContent = ""; return; }
    data = d;
    if (!data.camps.length) { say("loadMsg", "Your account can't manage a slideshow at any camp."); $("who").textContent = ""; return; }
    if (!data.camps.some((c) => c.camp === camp)) camp = data.camps[0].camp;
    $("fCamp").hidden = $("campLabel").hidden = data.camps.length < 2;
    $("fCamp").replaceChildren(...data.camps.map((c) => Object.assign(el("option", "", NAMES[c.camp] || c.camp), { value: c.camp, selected: c.camp === camp })));
    $("fCycle").min = data.limits.cycleMin;
    $("fCycle").max = data.limits.cycleMax;
    draw(cur());
    $("desk").hidden = false;
  }

  function draw(c) {
    slides = c.slides.map((s) => ({ ...s }));
    dirty = false;
    say("saveMsg", "");
    $("campLogo").src = camp === "fasr" ? "/assets/logo.png" : "/assets/camps/" + camp + ".png";
    $("who").textContent = (NAMES[camp] || camp) + (c.updated ? " · last changed " + when(c.updated) + (c.by ? " by " + c.by : "") : "");
    const url = location.origin + "/tv.html?camp=" + camp;
    $("tvLink").textContent = url;
    $("tvLink").href = $("tvOpen").href = "/tv.html?camp=" + camp;
    $("fCycle").value = c.cycle;
    $("fFit").value = c.fit;
    list();
  }

  const status = (s) => {
    const t = today();
    if (s.end && s.end < t) return ["Ended", "ended"];
    if (s.start && s.start > t) return ["Starts " + nice(s.start), "later"];
    return ["Showing", "now"];
  };
  function loop() {
    const showingNow = slides.filter((s) => status(s)[1] === "now").length, sec = Number($("fCycle").value) || 0;
    if (!showingNow || !sec) return say("loopNote", "");
    const total = showingNow * sec;
    $("loopNote").textContent = showingNow + (showingNow === 1 ? " picture is" : " pictures are") + " showing today, so the slideshow starts over every " + (total < 120 ? total + " seconds" : Math.round(total / 6) / 10 + " minutes") + ".";
  }

  function list() {
    $("empty").hidden = !!slides.length;
    $("addBtn").textContent = slides.length >= data.limits.maxSlides ? "The slideshow is full" : "Add pictures";
    $("fFiles").disabled = slides.length >= data.limits.maxSlides;
    $("list").replaceChildren(...slides.map((s, i) => {
      const li = el("li", "ss-item");
      const thumb = Object.assign(el("img", "ss-thumb"), { src: s.src, alt: s.caption || "Picture " + (i + 1), loading: "lazy" });
      const body = el("div", "ss-body");
      const [label, cls] = status(s);
      const head = el("div", "ss-head");
      head.append(el("b", "", String(i + 1)), el("span", "chip ss-" + cls, label));
      const field = (key, labelText, type) => {
        const box = el("div", "ss-field");
        const id = "f" + key + s.id;
        const inp = Object.assign(el("input"), { id, type, value: s[key] || "" });
        if (type === "text") { inp.maxLength = 140; inp.placeholder = "No caption"; }
        inp.addEventListener("input", () => { s[key] = inp.value; touch(); if (type === "date") { const [t, c] = status(s); head.lastChild.textContent = t; head.lastChild.className = "chip ss-" + c; loop(); } });
        box.append(Object.assign(el("label", "", labelText), { htmlFor: id }), inp);
        return box;
      };
      const dates = el("div", "ss-dates");
      dates.append(field("start", "Show from", "date"), field("end", "Show until", "date"));
      body.append(head, field("caption", "Caption", "text"), dates);
      const tools = el("div", "ss-tools");
      const btn = (text, cls, fn, off) => { const b = el("button", "btn " + cls, text); b.type = "button"; b.disabled = !!off; b.onclick = fn; return b; };
      const move = (d) => { const [x] = slides.splice(i, 1); slides.splice(i + d, 0, x); touch(); list(); $("list").children[i + d].querySelector("button").focus(); };
      tools.append(
        btn("Up", "ghost", () => move(-1), i === 0),
        btn("Down", "ghost", () => move(1), i === slides.length - 1),
        btn("Remove", "danger", () => remove(s)));
      li.append(thumb, body, tools);
      return li;
    }));
    loop();
  }

  async function save() {
    const sec = Number($("fCycle").value);
    if (!Number.isInteger(sec) || sec < data.limits.cycleMin || sec > data.limits.cycleMax) return say("saveMsg", "Seconds per picture must be a whole number from " + data.limits.cycleMin + " to " + data.limits.cycleMax + ".");
    const bad = slides.findIndex((s) => s.start && s.end && s.end < s.start);
    if (bad >= 0) return say("saveMsg", "Picture " + (bad + 1) + " ends before it starts. Check its dates.");
    $("save").disabled = true;
    try {
      const c = await send("settings", { cycle: sec, fit: $("fFit").value, slides: slides.map((s) => ({ id: s.id, caption: s.caption || "", start: s.start || "", end: s.end || "" })) });
      Object.assign(cur(), c);
      draw(c);
      say("saveMsg", "Saved. The TV will pick it up within a minute or two.", true);
    } catch (e) { say("saveMsg", e.message); }
    $("save").disabled = false;
  }

  async function remove(s) {
    if (!confirm("Remove this picture from the TV? It can't be brought back, but you can add it again.")) return;
    try {
      const c = await send("delete", { id: s.id });
      // Keep unsaved edits to the other pictures.
      const kept = new Map(slides.map((x) => [x.id, x]));
      Object.assign(cur(), c);
      slides = c.slides.map((x) => ({ ...x, ...(kept.get(x.id) || {}) }));
      list();
      say("addMsg", "Removed.", true);
    } catch (e) { say("addMsg", e.message); }
  }

  // Shrinks a picture to fit the TV (never enlarges it) and turns it into a JPEG. Read as a data: address,
  // because the site's security policy only lets pictures load from the site itself or data: addresses.
  function shrink(file) {
    return new Promise((resolve, reject) => {
      const bad = () => reject(new Error(file.name + " isn't a picture this browser can open."));
      const reader = new FileReader();
      reader.onerror = bad;
      reader.onload = () => {
        const img = new Image();
        img.onerror = bad;
        img.onload = () => {
          const k = Math.min(1, TV_W / img.naturalWidth, TV_H / img.naturalHeight);
          const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
          const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
          const g = c.getContext("2d");
          g.fillStyle = "#000"; g.fillRect(0, 0, w, h); // see-through parts show as black, like on the TV
          g.drawImage(img, 0, 0, w, h);
          resolve(c.toDataURL("image/jpeg", 0.86));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function add(files) {
    const room = data.limits.maxSlides - slides.length;
    const todo = [...files].slice(0, room);
    let done = 0;
    for (const f of todo) {
      say("addMsg", "Adding " + (done + 1) + " of " + todo.length + "…", true);
      try {
        const c = await send("upload", { data: await shrink(f) });
        const kept = new Map(slides.map((x) => [x.id, x]));
        Object.assign(cur(), c);
        slides = c.slides.map((x) => ({ ...x, ...(kept.get(x.id) || {}) }));
        list();
        done++;
      } catch (e) { say("addMsg", e.message); return; }
    }
    say("addMsg", done + (done === 1 ? " picture added." : " pictures added.") + (files.length > todo.length ? " The rest didn't fit: the slideshow holds " + data.limits.maxSlides + "." : ""), true);
  }

  $("fFiles").addEventListener("change", (e) => { const f = e.target.files; if (f && f.length) add(f).finally(() => (e.target.value = "")); });
  $("fCycle").addEventListener("input", () => { touch(); loop(); });
  $("fFit").addEventListener("change", touch);
  $("save").addEventListener("click", save);
  $("tvCopy").addEventListener("click", () => navigator.clipboard.writeText($("tvLink").textContent).then(() => say("saveMsg", "Address copied.", true), () => say("saveMsg", "Couldn't copy. Select the address above instead.")));
  $("fCamp").addEventListener("change", () => {
    if (dirty && !confirm("Switch camps without saving your changes?")) { $("fCamp").value = camp; return; }
    camp = $("fCamp").value;
    history.replaceState(null, "", "?camp=" + camp);
    draw(cur());
  });
  window.addEventListener("beforeunload", (e) => { if (dirty) e.preventDefault(); });
  load();
})();
