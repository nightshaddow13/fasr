"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { tableStore, split, PART } = require("../src/lib/tablestore");
const { createSlides, slidesStaffRequest, MAX_SLIDES } = require("../src/lib/slides");

// A stand-in for an Azure TableClient that refuses text values over 32K characters, like the real service.
function fakeTable() {
  const rows = new Map();
  const key = (p, r) => p + "|" + r;
  return {
    rows,
    async createTable() {},
    async upsertEntity(e, mode) {
      assert.strictEqual(mode, "Replace");
      for (const v of Object.values(e)) if (typeof v === "string" && v.length > 32 * 1024) throw Object.assign(new Error("PropertyValueTooLarge"), { statusCode: 400 });
      rows.set(key(e.partitionKey, e.rowKey), structuredClone(e));
    },
    async deleteEntity(p, r) { if (!rows.delete(key(p, r))) throw Object.assign(new Error("gone"), { statusCode: 404 }); },
    async *listEntities({ queryOptions }) {
      const p = /PartitionKey eq '(.*)'/.exec(queryOptions.filter)[1];
      for (const e of rows.values()) if (e.partitionKey === p) yield structuredClone(e);
    },
  };
}

test("short rows stay one value, as rows saved before this change are", async () => {
  const t = fakeTable();
  const s = tableStore(t, "x");
  await s.put("a", { hello: "world" });
  assert.deepStrictEqual(Object.keys(t.rows.get("x|a")).sort(), ["data", "partitionKey", "rowKey"]);
  assert.deepStrictEqual(await s.list(), [{ rowKey: "a", data: { hello: "world" } }]);
});

test("long rows split over several values and read back whole; a shorter save drops the extra pieces", async () => {
  const t = fakeTable();
  const s = tableStore(t, "x");
  const big = { text: "🔥".repeat(PART) + "end" }; // emoji are two characters each, so pieces must not cut one in two
  await s.put("a", big);
  const row = t.rows.get("x|a");
  assert.ok(row.data1 && row.data2);
  assert.deepStrictEqual((await s.list())[0].data, big);
  await s.put("a", { text: "short" });
  assert.strictEqual(t.rows.get("x|a").data1, undefined);
  assert.deepStrictEqual((await s.list())[0].data, { text: "short" });
});

test("split never cuts an emoji in two", () => {
  for (const size of [2, 3, 7]) {
    const parts = split("a🔥b🔥🔥c", size);
    assert.strictEqual(parts.join(""), "a🔥b🔥🔥c");
    for (const p of parts) assert.ok(!/[\ud800-\udbff]$/.test(p) && !/^[\udc00-\udfff]/.test(p));
  }
  assert.deepStrictEqual(split(""), [""]);
});

test("a full 100-picture slideshow with long captions saves to and loads from Table Storage", async () => {
  assert.strictEqual(MAX_SLIDES, 100);
  const t = fakeTable();
  let n = 0;
  const s = createSlides({ shows: tableStore(t, "slides"), pictures: (camp, id) => tableStore(t, "slidepic-" + camp + "-" + id) }, () => new Date("2027-03-06T15:00:00Z"), () => (++n).toString(16).padStart(12, "0"));
  const who = Buffer.from(JSON.stringify({ identityProvider: "aad", userDetails: "someone.with.a.long.name@example.com", userRoles: ["slideshow"] })).toString("base64");
  const post = (action, body) => slidesStaffRequest(s, { method: "POST", action, principal: who, contentType: "application/json", body });
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(96, 7)]).toString("base64");
  const caption = (i) => ("Picture " + i + " \"quoted\" ").padEnd(140, "x");
  for (let i = 0; i < MAX_SLIDES; i++) {
    const r = await post("upload", { camp: "fasr", data: jpeg, caption: caption(i), start: "2027-03-01", end: "2027-12-31" });
    assert.strictEqual(r.status, 200, "picture " + (i + 1));
  }
  assert.strictEqual((await post("upload", { camp: "fasr", data: jpeg })).status, 400); // 101st
  const row = t.rows.get("slides|fasr");
  assert.ok(row.data1, "the show row is longer than one value holds, so it is split");
  const staff = await slidesStaffRequest(s, { method: "GET", action: "", principal: who });
  const show = staff.body.camps.find((c) => c.camp === "fasr");
  assert.strictEqual(show.slides.length, 100);
  assert.strictEqual(show.slides[99].caption, caption(99));
  assert.strictEqual(staff.body.limits.maxSlides, 100);
  // Reordering all 100 saves too.
  const order = show.slides.map((x) => ({ id: x.id, caption: x.caption, start: x.start, end: x.end })).reverse();
  const r = await post("settings", { camp: "fasr", slides: order });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body.slides[0].caption, caption(99));
});
