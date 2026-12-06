// Cloudflare D1 behind the small interface lib/store.js uses.
export const d1 = (D1) => {
  const st = (sql, p = []) => D1.prepare(sql).bind(...p);
  const out = (r) => ({ changes: r.meta?.changes ?? 0, lastId: r.meta?.last_row_id, rows: r.results || [] });
  return {
    all: async (sql, p) => (await st(sql, p).all()).results,
    first: (sql, p) => st(sql, p).first(),
    run: async (sql, p) => out(await st(sql, p).run()),
    batch: async (list) => (await D1.batch(list.map(([sql, p]) => st(sql, p)))).map(out), // D1 runs a batch as one transaction
  };
};
