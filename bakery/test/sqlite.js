// node:sqlite with the same interface as lib/d1.js, schema from migrations/. Tests only.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';

export function sqlite(file = ':memory:') {
  const db = new DatabaseSync(file);
  const dir = new URL('../migrations/', import.meta.url);
  for (const f of readdirSync(dir).sort()) db.exec(readFileSync(new URL(f, dir), 'utf8'));
  const run = (sql, p = []) => {
    const s = db.prepare(sql);
    if (/^\s*SELECT/i.test(sql)) return { changes: 0, rows: s.all(...p) };
    const r = s.run(...p);
    return { changes: Number(r.changes), lastId: Number(r.lastInsertRowid), rows: [] };
  };
  return {
    all: async (sql, p = []) => db.prepare(sql).all(...p),
    first: async (sql, p = []) => db.prepare(sql).get(...p) ?? null,
    run: async (sql, p) => run(sql, p),
    batch: async (list) => {
      db.exec('BEGIN');
      try { const r = list.map(([sql, p]) => run(sql, p)); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
  };
}
