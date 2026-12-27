"use strict";
// Azure Table Storage adapter: list() / put(rowKey, obj) / remove(rowKey), all within one partition.
// Each row is stored as JSON. A table text value holds at most 32K characters, so longer JSON (a 100-picture
// slideshow, say) is split over data, data1, data2… and joined again when read. Short rows stay one value as before.
const PART = 30000;

// Splits text into pieces of at most `size` characters without cutting an emoji (a surrogate pair) in two.
function split(s, size = PART) {
  const out = [];
  for (let i = 0; i < s.length; ) {
    let end = Math.min(i + size, s.length);
    const c = s.charCodeAt(end - 1);
    if (end < s.length && end - 1 > i && c >= 0xd800 && c <= 0xdbff) end--; // a size of 1 has to cut it
    out.push(s.slice(i, end));
    i = end;
  }
  return out.length ? out : [""];
}
const joined = (e) => {
  let s = e.data || "";
  for (let n = 1; typeof e["data" + n] === "string"; n++) s += e["data" + n];
  return s;
};
const entity = (partitionKey, rowKey, obj) => {
  const e = { partitionKey, rowKey };
  split(JSON.stringify(obj)).forEach((p, n) => (e[n ? "data" + n : "data"] = p));
  return e;
};

function tableStore(client, partition) {
  return {
    async list() {
      const rows = [];
      try {
        for await (const e of client.listEntities({ queryOptions: { filter: "PartitionKey eq '" + partition + "'" } })) {
          rows.push({ rowKey: e.rowKey, data: JSON.parse(joined(e)) });
        }
      } catch (e) {
        if (e.statusCode !== 404) throw e; // table not created yet
      }
      return rows;
    },
    async put(rowKey, obj) {
      await client.createTable(); // no-op if it already exists
      // "Replace" drops any pieces a longer earlier version left behind.
      await client.upsertEntity(entity(partition, rowKey, obj), "Replace");
    },
    async remove(rowKey) {
      try { await client.deleteEntity(partition, rowKey); } catch (e) { if (e.statusCode !== 404) throw e; }
    },
  };
}
module.exports = { tableStore, split, PART };
