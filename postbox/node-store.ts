// SQLite through Node, for tests and for running the postbox on any ordinary server.
import { DatabaseSync } from 'node:sqlite';
import { TABLES, type Store } from './postbox.ts';

export function openStore(file = ':memory:'): Store {
  const db = new DatabaseSync(file);
  for (const table of TABLES) db.exec(table);
  return {
    all: async (sql, ...values) => db.prepare(sql).all(...(values as any[])),
    run: async (sql, ...values) => Number(db.prepare(sql).run(...(values as any[])).changes),
  };
}
