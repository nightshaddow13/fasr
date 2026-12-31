"use strict";
// TV slideshow: pictures that play full screen on a camp TV (/tv.html?camp=fasr) for news and announcements.
// Slideshow managers (role slideshow or slideshow_<camp>; camp admins too) add and remove pictures, put them in order,
// give each an optional caption and show-from / show-until dates, and set how many seconds each picture stays up.
// The TV page is public (it shows what a notice board would) and checks for changes by itself, so nobody has to touch the TV.
//
// Storage: the show for each camp is one row. Pictures live in Table Storage too, split into pieces of base64 text
// (a table value holds at most 32K characters), one partition per picture so reading one doesn't read the others.
// The browser shrinks pictures to TV size before upload, so a picture is usually a few hundred KB.
//
// HTML slides: a manager can paste an HTML page instead of a picture (for CSS animations, big text, countdown-style
// layouts). It's stored the same way and served on its own (GET /api/slides/{camp}/html/{id}) with a security policy
// that sandboxes it: styles, CSS animations, fonts and pictures work, but scripts, forms, pop-ups and plugins don't,
// and it can't reach the rest of the site. The TV shows it in a 1920x1080 frame scaled to the screen.
const { randomBytes } = require("node:crypto");
const { principal, camps, fail, reply, text, CAMP_IDS } = require("./roles");

const CYCLE = { min: 3, max: 600, start: 10 }; // seconds each picture shows
const FITS = ["contain", "cover"]; // whole picture (bars if needed) or fill the screen (edges cropped)
const MAX_SLIDES = 100;
const MAX_BYTES = 4 * 1024 * 1024; // after decoding
const MAX_HTML = 200 * 1024; // an HTML slide's page
const HTML = "text/html";
// What an HTML slide is allowed to do (also sent from staticwebapp.config.json for /api/slides/*).
const HTML_POLICY = "sandbox; default-src 'none'; style-src 'unsafe-inline' https:; img-src data: https:; font-src data: https:; media-src data: https:; frame-ancestors 'self'";
const PIECE = 30000; // base64 characters per stored piece

const blank = () => ({ cycle: CYCLE.start, fit: "contain", slides: [], updated: "", by: "" });
const isDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T12:00:00Z"));
const campDay = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const src = (camp, s) => (s.type === HTML ? "/api/slides/" + camp + "/html/" + s.id + "?v=" + (s.rev || 1) : "/api/slides/" + camp + "/image/" + s.id);
const kindOf = (s) => (s.type === HTML ? "html" : "image");
const showing = (s, day) => (!s.start || s.start <= day) && (!s.end || s.end >= day);

// What the picture really is, from its first bytes (not from what the browser said).
function kind(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length > 12 && buf.toString("latin1", 0, 4) === "RIFF" && buf.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  if (buf.length > 6 && /^GIF8[79]a$/.test(buf.toString("latin1", 0, 6))) return "image/gif";
  return "";
}

// shows: list/put/remove rows keyed by camp. pictures(camp, id): list/put/remove rows of one picture's pieces.
function createSlides({ shows, pictures }, now = () => new Date(), newId = () => randomBytes(6).toString("hex")) {
  const load = async (camp) => {
    const row = (await shows.list()).find((r) => r.rowKey === camp);
    return row ? { ...blank(), ...row.data } : blank();
  };
  const staffView = (camp, show) => ({ camp, cycle: show.cycle, fit: show.fit, updated: show.updated, by: show.by, slides: show.slides.map((s) => ({ id: s.id, kind: kindOf(s), caption: s.caption, start: s.start, end: s.end, added: s.added, bytes: s.bytes, src: src(camp, s) })) });
  const mine = (who, camp) => CAMP_IDS.includes(camp) && camps(who, "slideshow").includes(camp);
  const save = (camp, show, who) => shows.put(camp, { ...show, updated: now().toISOString(), by: who.user });
  const dropPicture = async (camp, id) => {
    const store = pictures(camp, id);
    for (const r of await store.list()) await store.remove(r.rowKey);
  };
  // Stores a slide's content in pieces; returns how many.
  const keep = async (camp, id, b64) => {
    const store = pictures(camp, id), parts = Math.ceil(b64.length / PIECE);
    for (let i = 0; i < parts; i++) await store.put(String(i).padStart(4, "0"), { b: b64.slice(i * PIECE, (i + 1) * PIECE) });
    return parts;
  };
  const pageOf = (html) => {
    const t = typeof html === "string" ? html.replace(/\r\n?/g, "\n") : "";
    if (!t.trim()) return { error: "Paste the slide's HTML." };
    const bytes = Buffer.from(t, "utf8");
    if (bytes.length > MAX_HTML) return { error: "That HTML is too long (" + Math.round(MAX_HTML / 1024) + " KB at most). Use picture files for big images." };
    return { bytes };
  };

  return {
    // ---- the TV ----
    async show(camp) {
      if (!CAMP_IDS.includes(camp)) return fail(404, "Unknown camp.");
      const s = await load(camp);
      const day = campDay(now());
      return reply(200, { camp, cycle: s.cycle, fit: s.fit, version: s.updated, slides: s.slides.filter((x) => showing(x, day)).map((x) => ({ id: x.id, kind: kindOf(x), caption: x.caption || "", src: src(camp, x) })) });
    },
    // The picture itself: { status, type, bytes } or a fail().
    // html: true for an HTML slide (each kind only comes from its own address).
    async picture(camp, id, html = false) {
      if (!CAMP_IDS.includes(camp) || !/^[a-f0-9]{12}$/.test(id || "")) return fail(404, "Not found.");
      const slide = (await load(camp)).slides.find((s) => s.id === id);
      if (!slide || (slide.type === HTML) !== html) return fail(404, "Not found.");
      const rows = (await pictures(camp, id).list()).sort((a, b) => a.rowKey.localeCompare(b.rowKey));
      if (rows.length !== slide.parts) return fail(404, "Not found.");
      const bytes = Buffer.from(rows.map((r) => r.data.b).join(""), "base64");
      return { status: 200, type: slide.type, bytes, ...(html ? { policy: HTML_POLICY } : {}) };
    },

    // ---- managers ----
    async staff(who) {
      const list = CAMP_IDS.filter((c) => mine(who, c));
      const out = [];
      for (const camp of list) out.push(staffView(camp, await load(camp)));
      return reply(200, { camps: out, limits: { cycleMin: CYCLE.min, cycleMax: CYCLE.max, maxSlides: MAX_SLIDES, maxBytes: MAX_BYTES, maxHtml: MAX_HTML } });
    },
    // { camp, data: base64 (a data: URL is fine too), caption?, start?, end? } adds one picture at the end.
    // { camp, html, caption?, start?, end? } adds an HTML slide instead.
    async upload(who, body) {
      const camp = body && body.camp;
      if (!mine(who, camp)) return fail(403, "You can't manage this camp's slideshow.");
      const show = await load(camp);
      if (show.slides.length >= MAX_SLIDES) return fail(400, "The slideshow is full (" + MAX_SLIDES + " pictures). Remove one first.");
      if (typeof body.html === "string") {
        const page = pageOf(body.html);
        if (page.error) return fail(400, page.error);
        const dates = datesOf(body);
        if (dates.error) return fail(400, dates.error);
        let id = newId();
        for (let i = 0; i < 5 && show.slides.some((s) => s.id === id); i++) id = newId();
        const parts = await keep(camp, id, page.bytes.toString("base64"));
        show.slides.push({ id, type: HTML, rev: 1, parts, bytes: page.bytes.length, caption: text(body.caption, 140), start: dates.start, end: dates.end, added: now().toISOString(), by: who.user });
        await save(camp, show, who);
        return reply(200, staffView(camp, await load(camp)));
      }
      const b64 = typeof body.data === "string" ? body.data.replace(/^data:[^,]*,/, "").replace(/\s+/g, "") : "";
      if (!b64 || !/^[A-Za-z0-9+/]+=*$/.test(b64)) return fail(400, "Choose a picture to add.");
      const bytes = Buffer.from(b64, "base64");
      if (bytes.length > MAX_BYTES) return fail(400, "That picture is too big. Try a smaller one.");
      const type = kind(bytes);
      if (!type) return fail(400, "That file isn't a picture the TV can show (use JPEG, PNG, WebP or GIF).");
      const dates = datesOf(body);
      if (dates.error) return fail(400, dates.error);
      const clean64 = bytes.toString("base64"); // canonical form
      let id = newId();
      for (let i = 0; i < 5 && show.slides.some((s) => s.id === id); i++) id = newId();
      const store = pictures(camp, id);
      const parts = Math.ceil(clean64.length / PIECE);
      for (let i = 0; i < parts; i++) await store.put(String(i).padStart(4, "0"), { b: clean64.slice(i * PIECE, (i + 1) * PIECE) });
      const slide = { id, type, parts, bytes: bytes.length, caption: text(body.caption, 140), start: dates.start, end: dates.end, added: now().toISOString(), by: who.user };
      show.slides.push(slide);
      await save(camp, show, who);
      return reply(200, staffView(camp, await load(camp)));
    },
    // { camp, cycle, fit, slides: [{ id, caption, start, end }] }: seconds per picture, fit, and the pictures' order,
    // captions and dates. Pictures left out of the list keep their place at the end; removing one is its own step.
    async settings(who, body) {
      const camp = body && body.camp;
      if (!mine(who, camp)) return fail(403, "You can't manage this camp's slideshow.");
      const show = await load(camp);
      if (body.cycle !== undefined) {
        const n = Number(body.cycle);
        if (!Number.isInteger(n) || n < CYCLE.min || n > CYCLE.max) return fail(400, "Seconds per picture must be a whole number from " + CYCLE.min + " to " + CYCLE.max + ".");
        show.cycle = n;
      }
      if (body.fit !== undefined) {
        if (!FITS.includes(body.fit)) return fail(400, "Unknown fit.");
        show.fit = body.fit;
      }
      if (Array.isArray(body.slides)) {
        const byId = new Map(show.slides.map((s) => [s.id, s]));
        const order = [];
        for (const x of body.slides) {
          const s = x && byId.get(x.id);
          if (!s || order.includes(s)) continue;
          const dates = datesOf(x);
          if (dates.error) return fail(400, dates.error);
          order.push({ ...s, caption: text(x.caption, 140), start: dates.start, end: dates.end });
        }
        show.slides = [...order, ...show.slides.filter((s) => !order.some((o) => o.id === s.id))];
      }
      await save(camp, show, who);
      return reply(200, staffView(camp, await load(camp)));
    },
    // { camp, id, html } replaces an HTML slide's page. The TV shows the new one the next time the slide comes up.
    async editHtml(who, body) {
      const camp = body && body.camp;
      if (!mine(who, camp)) return fail(403, "You can't manage this camp's slideshow.");
      const show = await load(camp);
      const slide = show.slides.find((s) => s.id === body.id);
      if (!slide || slide.type !== HTML) return fail(404, "That HTML slide is gone.");
      const page = pageOf(body.html);
      if (page.error) return fail(400, page.error);
      await dropPicture(camp, slide.id);
      slide.parts = await keep(camp, slide.id, page.bytes.toString("base64"));
      slide.bytes = page.bytes.length;
      slide.rev = (slide.rev || 1) + 1;
      await save(camp, show, who);
      return reply(200, staffView(camp, await load(camp)));
    },
    // { camp, id } removes a picture for good.
    async remove(who, body) {
      const camp = body && body.camp;
      if (!mine(who, camp)) return fail(403, "You can't manage this camp's slideshow.");
      const show = await load(camp);
      if (!show.slides.some((s) => s.id === body.id)) return fail(404, "That picture is already gone.");
      show.slides = show.slides.filter((s) => s.id !== body.id);
      await save(camp, show, who);
      await dropPicture(camp, body.id);
      return reply(200, staffView(camp, await load(camp)));
    },
  };
}

function datesOf(x) {
  const start = x && x.start ? x.start : "", end = x && x.end ? x.end : "";
  if ((start && !isDate(start)) || (end && !isDate(end))) return { error: "Dates must look like 2027-03-13." };
  if (start && end && end < start) return { error: "A picture's last day can't be before its first day." };
  return { start, end };
}

// Public: GET /api/slides/{camp}, GET /api/slides/{camp}/image/{id}, GET /api/slides/{camp}/html/{id}.
async function slidesRequest(s, { method, camp, action, id }) {
  if (method !== "GET") return fail(405, "Not allowed.");
  if (!action) return s.show(camp);
  if (action === "image") return s.picture(camp, id);
  if (action === "html") return s.picture(camp, id, true);
  return fail(404, "Not found.");
}

// Staff: GET /api/staff/slides; POST /api/staff/slides/{settings|upload|html|delete}. JSON only, so other sites can't post.
async function slidesStaffRequest(s, { method, action, principal: header, contentType, body }) {
  const who = principal(header);
  if (!camps(who, "slideshow").length) return fail(403, "Your account does not have access to this page.");
  if (method === "GET") return action ? fail(404, "Not found.") : s.staff(who);
  if (!/^application\/json\b/i.test(contentType || "")) return fail(415, "Send JSON.");
  if (action === "settings") return s.settings(who, body);
  if (action === "upload") return s.upload(who, body);
  if (action === "html") return s.editHtml(who, body);
  if (action === "delete") return s.remove(who, body);
  return fail(404, "Not found.");
}

module.exports = { createSlides, slidesRequest, slidesStaffRequest, kind, CYCLE, MAX_SLIDES, MAX_BYTES, MAX_HTML, HTML_POLICY, PIECE };
