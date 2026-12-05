"use strict";
// Azure Table Storage adapter: list() / put(rowKey, obj) / remove(rowKey), all within one partition.
function tableStore(client, partition) {
  return {
    async list() {
      const rows = [];
      try {
        for await (const e of client.listEntities({ queryOptions: { filter: "PartitionKey eq '" + partition + "'" } })) {
          rows.push({ rowKey: e.rowKey, data: JSON.parse(e.data) });
        }
      } catch (e) {
        if (e.statusCode !== 404) throw e; // table not created yet
      }
      return rows;
    },
    async put(rowKey, obj) {
      await client.createTable(); // no-op if it already exists
      await client.upsertEntity({ partitionKey: partition, rowKey, data: JSON.stringify(obj) }, "Replace");
    },
    async remove(rowKey) {
      try { await client.deleteEntity(partition, rowKey); } catch (e) { if (e.statusCode !== 404) throw e; }
    },
  };
}
module.exports = { tableStore };
