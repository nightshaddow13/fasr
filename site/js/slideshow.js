"use strict";
// TV slideshow manager: add and remove pictures, put them in order, captions and dates, seconds per picture.
// The server checks every request (lib/slides.js); this only shows what it sends back. Nothing here is saved
// until Save changes, except adding and removing a picture, which take effect right away.
// HTML slides are added and edited in their own box and saved right away too; their thumbnails are the live page
// in a sandboxed frame, so you see the animation as the TV will.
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
  // Keeps unsaved edits to the other slides when the server sends the list back.
  const merge = (c) => { const kept = new Map(slides.map((x) => [x.id, x])); Object.assign(cur(), c); slides = c.slides.map((x) => ({ ...x, ...(kept.get(x.id) || {}), src: x.src, bytes: x.bytes })); list(); };

  // A live, scaled-down view of an HTML slide (sandboxed: no scripts, not this site's origin).
  function screen(src, cls) {
    const box = el("div", "ss-screen" + (cls ? " " + cls : ""));
    const f = el("iframe");
    f.setAttribute("sandbox", "");
    f.setAttribute("tabindex", "-1");
    f.setAttribute("loading", "lazy");
    f.title = "HTML slide preview";
    f.src = src;
    box.append(f);
    const fit = () => { if (box.clientWidth) f.style.transform = "scale(" + box.clientWidth / TV_W + ")"; };
    new ResizeObserver(fit).observe(box);
    return box;
  }

  const TEMPLATES = {
    welcome: `<!doctype html>
<style>
  body { margin: 0; height: 1080px; display: grid; place-items: center; overflow: hidden;
         font-family: "Trebuchet MS", Arial, sans-serif; color: #fff;
         background: linear-gradient(120deg, #0b2433, #1d5b3a, #0b2433); background-size: 300% 300%;
         animation: drift 18s ease-in-out infinite; }
  h1 { margin: 0; font-size: 150px; animation: rise 1.4s ease-out both; }
  p  { margin: 20px 0 0; font-size: 64px; color: #fcb81c; text-align: center; animation: rise 1.4s .6s ease-out both; }
  @keyframes rise  { from { opacity: 0; transform: translateY(80px); } to { opacity: 1; transform: none; } }
  @keyframes drift { 50% { background-position: 100% 50%; } }
</style>
<div>
  <h1>Welcome to Camp!</h1>
  <p>Check in at the Trading Post</p>
</div>`,
    event: `<!doctype html>
<style>
  body { margin: 0; height: 1080px; display: grid; place-items: center; text-align: center; overflow: hidden;
         font-family: "Trebuchet MS", Arial, sans-serif; color: #fff4e0; background: #10202b; }
  .tag  { font-size: 56px; letter-spacing: 12px; text-transform: uppercase; color: #fcb81c; animation: fade 1s both; }
  h1    { margin: 10px 0; font-size: 130px; animation: fade 1s .4s both; }
  .time { display: inline-block; margin-top: 30px; padding: 20px 60px; border-radius: 999px; font-size: 90px; font-weight: 700;
          background: #c8102e; animation: fade 1s .8s both, pulse 2s 2s ease-in-out infinite; }
  @keyframes fade  { from { opacity: 0; } }
  @keyframes pulse { 50% { transform: scale(1.08); } }
</style>
<div>
  <div class="tag">Tonight</div>
  <h1>Campfire at the Amphitheater</h1>
  <div class="time">7:30 PM</div>
</div>`,
    ticker: `<!doctype html>
<style>
  body { margin: 0; height: 1080px; overflow: hidden; font-family: "Trebuchet MS", Arial, sans-serif;
         color: #fff; background: #0b2433; }
  h1 { margin: 0; padding: 120px 100px 0; font-size: 110px; color: #fcb81c; }
  ul { margin: 40px 0 0; padding: 0 100px; list-style: none; font-size: 64px; line-height: 1.5; }
  li { animation: in .8s both; }
  li:nth-child(2) { animation-delay: .5s; } li:nth-child(3) { animation-delay: 1s; }
  .bar { position: absolute; left: 0; right: 0; bottom: 0; padding: 30px 0; background: #c8102e;
         font-size: 56px; font-weight: 700; white-space: nowrap; }
  .bar span { display: inline-block; padding-left: 100%; animation: scroll 22s linear infinite; }
  @keyframes in     { from { opacity: 0; transform: translateX(-60px); } }
  @keyframes scroll { to { transform: translateX(-100%); } }
</style>
<h1>Today at Camp</h1>
<ul>
  <li>Breakfast 7:30 AM</li>
  <li>Waterfront opens 9:00 AM</li>
  <li>Flag ceremony 6:00 PM</li>
</ul>
<div class="bar"><span>Drink water and wear sunscreen ★ Buddy system at the waterfront ★ Lights out 10:00 PM</span></div>`,
  };

  let editing = null; // the HTML slide being edited, or null for a new one
  function openHtml(s) {
    editing = s || null;
    $("htmlBox").hidden = false;
    document.body.classList.add("ss-editing"); // the page's Save changes stops floating over the HTML box
    $("htmlTitle").textContent = s ? "Edit HTML slide" : "New HTML slide";
    $("htmlSave").textContent = s ? "Save this slide" : "Add to the slideshow";
    $("fTemplate").value = "";
    $("fHtmlCaption").value = s ? s.caption || "" : "";
    $("fHtmlCaption").closest("div").hidden = !!s; // an existing slide's caption is edited in the list
    say("htmlMsg", "");
    $("htmlPreviewBox").hidden = !s;
    $("htmlPreview").replaceChildren();
    if (s) {
      $("htmlPreview").append(screen(s.src));
      $("fHtml").value = "Loading…";
      fetch(s.src, { cache: "no-store" }).then((r) => (r.ok ? r.text() : Promise.reject())).then((t) => { $("fHtml").value = t; size(); }, () => { $("fHtml").value = ""; say("htmlMsg", "Couldn't load this slide's HTML. Refresh to try again."); });
    } else {
      $("fHtml").value = TEMPLATES.welcome;
    }
    size();
    $("htmlBox").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  const size = () => {
    const n = new Blob([$("fHtml").value]).size, max = data.limits.maxHtml || 204800;
    $("htmlSize").textContent = Math.ceil(n / 1024) + " KB of " + Math.round(max / 1024) + " KB";
    $("htmlSize").classList.toggle("msg", n > max);
  };
  async function saveHtml() {
    const html = $("fHtml").value;
    if (!html.trim()) return say("htmlMsg", "Write or paste the slide's HTML first.");
    if (/<script/i.test(html)) say("htmlMsg", "Note: scripts won't run on the TV. Saving anyway…", true);
    $("htmlSave").disabled = true;
    try {
      const c = editing ? await send("html", { id: editing.id, html }) : await send("upload", { html, caption: $("fHtmlCaption").value });
      merge(c);
      const id = editing ? editing.id : c.slides[c.slides.length - 1].id;
      say("addMsg", editing ? "HTML slide saved. The TV shows the new version next time it comes up." : "HTML slide added.", true);
      openHtml(slides.find((x) => x.id === id));
      say("htmlMsg", "Saved.", true);
    } catch (e) { say("htmlMsg", e.message); }
    $("htmlSave").disabled = false;
  }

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
    $("fFiles").disabled = $("htmlNew").disabled = slides.length >= data.limits.maxSlides;
    $("list").replaceChildren(...slides.map((s, i) => {
      const li = el("li", "ss-item");
      const html = s.kind === "html";
      const thumb = html ? screen(s.src, "ss-thumb") : Object.assign(el("img", "ss-thumb"), { src: s.src, alt: s.caption || "Picture " + (i + 1), loading: "lazy" });
      const body = el("div", "ss-body");
      const [label, cls] = status(s);
      const head = el("div", "ss-head");
      head.append(el("b", "", String(i + 1)), ...(html ? [el("span", "chip ss-kind", "HTML")] : []), el("span", "chip ss-" + cls, label));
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
        ...(html ? [btn("Edit HTML", "ghost", () => openHtml(s))] : []),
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
      merge(c);
      if (editing && editing.id === s.id) { $("htmlBox").hidden = true; editing = null; document.body.classList.remove("ss-editing"); }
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
        merge(await send("upload", { data: await shrink(f) }));
        done++;
      } catch (e) { say("addMsg", e.message); return; }
    }
    say("addMsg", done + (done === 1 ? " picture added." : " pictures added.") + (files.length > todo.length ? " The rest didn't fit: the slideshow holds " + data.limits.maxSlides + "." : ""), true);
  }

  $("fFiles").addEventListener("change", (e) => { const f = e.target.files; if (f && f.length) add(f).finally(() => (e.target.value = "")); });
  $("fCycle").addEventListener("input", () => { touch(); loop(); });
  $("fFit").addEventListener("change", touch);
  $("save").addEventListener("click", save);
  $("htmlNew").addEventListener("click", () => openHtml(null));
  $("htmlCancel").addEventListener("click", () => { $("htmlBox").hidden = true; editing = null; document.body.classList.remove("ss-editing"); });
  $("htmlSave").addEventListener("click", saveHtml);
  $("fHtml").addEventListener("input", size);
  $("fTemplate").addEventListener("change", () => { const t = TEMPLATES[$("fTemplate").value]; const now = $("fHtml").value.trim(); if (t && (!now || Object.values(TEMPLATES).some((x) => x.trim() === now) || confirm("Replace what's in the box with this example?"))) { $("fHtml").value = t; size(); } $("fTemplate").value = ""; });
  $("tvCopy").addEventListener("click", () => navigator.clipboard.writeText($("tvLink").textContent).then(() => say("saveMsg", "Address copied.", true), () => say("saveMsg", "Couldn't copy. Select the address above instead.")));
  $("fCamp").addEventListener("change", () => {
    if (dirty && !confirm("Switch camps without saving your changes?")) { $("fCamp").value = camp; return; }
    camp = $("fCamp").value;
    $("htmlBox").hidden = true; editing = null; document.body.classList.remove("ss-editing");
    history.replaceState(null, "", "?camp=" + camp);
    draw(cur());
  });
  window.addEventListener("beforeunload", (e) => { if (dirty) e.preventDefault(); });
  load();
})();
