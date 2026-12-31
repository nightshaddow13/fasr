"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { createSlides, slidesRequest, slidesStaffRequest, PIECE, MAX_SLIDES } = require("../src/lib/slides");

const memory = () => {
  const map = new Map();
  return { map, list: async () => [...map].map(([rowKey, data]) => ({ rowKey, data: structuredClone(data) })), put: async (k, v) => void map.set(k, structuredClone(v)), remove: async (k) => void map.delete(k) };
};
const header = (user, roles) => Buffer.from(JSON.stringify({ identityProvider: "github", userDetails: user, userRoles: roles })).toString("base64");
// A tiny real JPEG header followed by filler, so it passes the picture check.
const jpeg = (size = 100) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size - 4, 7)]);

function setup(day = "2027-03-06T15:00:00Z") {
  let n = 0;
  const pics = new Map();
  const stores = { shows: memory(), pictures: (camp, id) => { const k = camp + "-" + id; if (!pics.has(k)) pics.set(k, memory()); return pics.get(k); } };
  let clock = new Date(day);
  const s = createSlides(stores, () => clock, () => (++n).toString(16).padStart(12, "0"));
  const tv = (camp, action, id) => slidesRequest(s, { method: "GET", camp, action, id });
  const staff = (roles, action, body) => slidesStaffRequest(s, { method: body ? "POST" : "GET", action, principal: header("ann", roles), contentType: "application/json", body });
  return { stores, pics, tv, staff, setDay: (d) => (clock = new Date(d)) };
}

test("only slideshow managers and camp admins can manage, and only at their camps", async () => {
  const { staff } = setup();
  assert.strictEqual((await staff([], "")).status, 403);
  assert.strictEqual((await staff(["huntmaster"], "")).status, 403);
  const mine = await staff(["slideshow_shsr"], "");
  assert.deepStrictEqual(mine.body.camps.map((c) => c.camp), ["shsr"]);
  assert.strictEqual((await staff(["slideshow"], "")).body.camps.length, 4);
  assert.deepStrictEqual((await staff(["campadmin_fasr"], "")).body.camps.map((c) => c.camp), ["fasr"]);
  assert.strictEqual((await staff(["slideshow_shsr"], "upload", { camp: "fasr", data: jpeg().toString("base64") })).status, 403);
  assert.strictEqual((await staff(["slideshow_shsr"], "settings", { camp: "fasr", cycle: 20 })).status, 403);
  assert.strictEqual((await staff(["slideshow_fasr"], "settings", { camp: "fasr", cycle: 20 })).status, 200);
});

test("staff posts must be JSON", async () => {
  const { stores } = setup();
  const s = createSlides(stores);
  const r = await slidesStaffRequest(s, { method: "POST", action: "settings", principal: header("ann", ["slideshow"]), contentType: "text/plain", body: {} });
  assert.strictEqual(r.status, 415);
});

test("a picture uploads in pieces and the TV gets it back byte for byte", async () => {
  const { staff, tv, pics } = setup();
  const big = jpeg(PIECE * 2); // more than two pieces once in base64
  const r = await staff(["slideshow"], "upload", { camp: "fasr", data: "data:image/jpeg;base64," + big.toString("base64"), caption: "  Pancake breakfast\nSaturday 8 AM " });
  assert.strictEqual(r.status, 200);
  const slide = r.body.slides[0];
  assert.strictEqual(slide.caption, "Pancake breakfast Saturday 8 AM");
  assert.strictEqual(slide.src, "/api/slides/fasr/image/" + slide.id);
  assert.strictEqual(pics.get("fasr-" + slide.id).map.size, 3);
  const show = await tv("fasr", "");
  assert.strictEqual(show.status, 200);
  assert.strictEqual(show.body.cycle, 10);
  assert.strictEqual(show.body.fit, "contain");
  assert.deepStrictEqual(show.body.slides, [{ id: slide.id, kind: "image", caption: "Pancake breakfast Saturday 8 AM", src: slide.src }]);
  const pic = await tv("fasr", "image", slide.id);
  assert.strictEqual(pic.type, "image/jpeg");
  assert.ok(pic.bytes.equals(big));
  // Other camps don't see it, and made-up ids don't load.
  assert.deepStrictEqual((await tv("shsr", "")).body.slides, []);
  assert.strictEqual((await tv("shsr", "image", slide.id)).status, 404);
  assert.strictEqual((await tv("fasr", "image", "../../x")).status, 404);
  assert.strictEqual((await tv("nowhere", "")).status, 404);
});

test("uploads must really be pictures, within the size and count limits", async () => {
  const { staff } = setup();
  const up = (data) => staff(["slideshow"], "upload", { camp: "fasr", data });
  assert.strictEqual((await up("")).status, 400);
  assert.strictEqual((await up("not base64 at all!")).status, 400);
  assert.strictEqual((await up(Buffer.from("<script>alert(1)</script>").toString("base64"))).status, 400);
  assert.strictEqual((await up(jpeg(4 * 1024 * 1024 + 10).toString("base64"))).status, 400);
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]);
  assert.strictEqual((await up(png.toString("base64"))).status, 200);
  for (let i = 1; i < MAX_SLIDES; i++) assert.strictEqual((await up(jpeg().toString("base64"))).status, 200);
  assert.strictEqual((await up(jpeg().toString("base64"))).status, 400); // full
  assert.strictEqual((await staff(["slideshow"], "upload", { camp: "shsr", data: jpeg().toString("base64"), start: "2027-03-10", end: "2027-03-01" })).status, 400);
});

test("seconds per picture, fit, order, captions and dates save; dates decide what the TV shows", async () => {
  const { staff, tv, setDay } = setup("2027-03-06T15:00:00Z");
  const add = async (caption) => (await staff(["slideshow"], "upload", { camp: "fasr", data: jpeg().toString("base64"), caption })).body.slides.at(-1).id;
  const a = await add("A"), b = await add("B"), c = await add("C");
  const set = (body) => staff(["slideshow"], "settings", { camp: "fasr", ...body });
  assert.strictEqual((await set({ cycle: 2 })).status, 400);
  assert.strictEqual((await set({ cycle: 601 })).status, 400);
  assert.strictEqual((await set({ cycle: 7.5 })).status, 400);
  assert.strictEqual((await set({ fit: "stretch" })).status, 400);
  assert.strictEqual((await set({ slides: [{ id: a, start: "March 1" }] })).status, 400);
  const r = await set({ cycle: 15, fit: "cover", slides: [{ id: c, caption: "Sea" }, { id: a, caption: "A", start: "2027-03-10" }, { id: "nope" }] });
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.body.slides.map((s) => s.id), [c, a, b]); // b wasn't listed: kept at the end
  assert.strictEqual(r.body.by, "ann");
  let show = (await tv("fasr", "")).body;
  assert.strictEqual(show.cycle, 15);
  assert.strictEqual(show.fit, "cover");
  assert.deepStrictEqual(show.slides.map((s) => s.caption), ["Sea", "B"]); // A starts on the 10th
  setDay("2027-03-10T04:30:00Z"); // still the 9th at camp
  assert.deepStrictEqual((await tv("fasr", "")).body.slides.map((s) => s.caption), ["Sea", "B"]);
  setDay("2027-03-10T05:30:00Z"); // the 10th at camp
  assert.deepStrictEqual((await tv("fasr", "")).body.slides.map((s) => s.caption), ["Sea", "A", "B"]);
  await set({ slides: [{ id: c, caption: "Sea", end: "2027-03-09" }, { id: a, caption: "A" }, { id: b, caption: "B" }] });
  show = (await tv("fasr", "")).body;
  assert.deepStrictEqual(show.slides.map((s) => s.caption), ["A", "B"]); // Sea ended yesterday
});

test("removing a picture takes it off the TV and deletes its pieces", async () => {
  const { staff, tv, pics } = setup();
  const r = await staff(["slideshow_fasr"], "upload", { camp: "fasr", data: jpeg(PIECE).toString("base64") });
  const id = r.body.slides[0].id;
  assert.strictEqual((await staff(["slideshow_shsr"], "delete", { camp: "fasr", id })).status, 403);
  const gone = await staff(["slideshow_fasr"], "delete", { camp: "fasr", id });
  assert.strictEqual(gone.status, 200);
  assert.deepStrictEqual(gone.body.slides, []);
  assert.strictEqual(pics.get("fasr-" + id).map.size, 0);
  assert.strictEqual((await tv("fasr", "image", id)).status, 404);
  assert.strictEqual((await staff(["slideshow_fasr"], "delete", { camp: "fasr", id })).status, 404);
});

test("the TV only reads", async () => {
  const { stores } = setup();
  const s = createSlides(stores);
  assert.strictEqual((await slidesRequest(s, { method: "POST", camp: "fasr", action: "" })).status, 405);
  assert.strictEqual((await slidesRequest(s, { method: "GET", camp: "fasr", action: "other" })).status, 404);
});

test("HTML slides: added, served sandboxed, edited, and kept apart from pictures", async () => {
  const { staff, tv } = setup();
  const { MAX_HTML, HTML_POLICY } = require("../src/lib/slides");
  const page = '<style>h1{animation:pop 2s infinite}@keyframes pop{50%{transform:scale(1.1)}}</style><h1>Cracker Barrel Night — 6 PM</h1>';
  assert.strictEqual((await staff(["slideshow_fasr"], "upload", { camp: "fasr", html: "   " })).status, 400);
  assert.strictEqual((await staff(["slideshow_fasr"], "upload", { camp: "fasr", html: "x".repeat(MAX_HTML + 1) })).status, 400);
  assert.strictEqual((await staff(["slideshow_shsr"], "upload", { camp: "fasr", html: page })).status, 403);
  const added = await staff(["slideshow_fasr"], "upload", { camp: "fasr", html: page, caption: "Tonight" });
  assert.strictEqual(added.status, 200);
  const slide = added.body.slides[0];
  assert.deepStrictEqual([slide.kind, slide.caption, slide.src], ["html", "Tonight", "/api/slides/fasr/html/" + slide.id + "?v=1"]);
  // The TV gets it, marked as HTML.
  const show = await tv("fasr", "", "");
  assert.deepStrictEqual(show.body.slides.map((x) => [x.kind, x.src]), [["html", slide.src]]);
  // Served with the sandbox policy, as the exact page; never from the picture address, and pictures never from here.
  const served = await tv("fasr", "html", slide.id);
  assert.deepStrictEqual([served.status, served.type, served.policy, served.bytes.toString("utf8")], [200, "text/html", HTML_POLICY, page]);
  assert.match(HTML_POLICY, /^sandbox;/);
  assert.doesNotMatch(HTML_POLICY, /script-src|allow-scripts/);
  assert.strictEqual((await tv("fasr", "image", slide.id)).status, 404);
  const pic = (await staff(["slideshow_fasr"], "upload", { camp: "fasr", data: jpeg().toString("base64") })).body.slides[1];
  assert.strictEqual(pic.kind, "image");
  assert.strictEqual((await tv("fasr", "html", pic.id)).status, 404);
  // Editing replaces the page and changes its address so the TV doesn't keep an old copy.
  const long = "<p>" + "Welcome to camp! ".repeat(3000) + "</p>"; // several stored pieces
  const edited = await staff(["slideshow_fasr"], "html", { camp: "fasr", id: slide.id, html: long });
  assert.strictEqual(edited.status, 200);
  assert.strictEqual(edited.body.slides[0].src, "/api/slides/fasr/html/" + slide.id + "?v=2");
  assert.strictEqual((await tv("fasr", "html", slide.id)).bytes.toString("utf8"), long);
  assert.strictEqual((await staff(["slideshow_fasr"], "html", { camp: "fasr", id: pic.id, html: page })).status, 404); // pictures aren't HTML
  // Captions, dates and order work like pictures; removing deletes its stored page.
  const moved = await staff(["slideshow_fasr"], "settings", { camp: "fasr", slides: [{ id: pic.id }, { id: slide.id, caption: "Tonight!", start: "2027-03-07" }] });
  assert.deepStrictEqual(moved.body.slides.map((x) => x.kind), ["image", "html"]);
  assert.deepStrictEqual((await tv("fasr", "", "")).body.slides.map((x) => x.kind), ["image"]); // starts tomorrow
  assert.strictEqual((await staff(["slideshow_fasr"], "delete", { camp: "fasr", id: slide.id })).status, 200);
  assert.strictEqual((await tv("fasr", "html", slide.id)).status, 404);
});
