import type { PGlite } from '@electric-sql/pglite';
import { SCHEMA_SQL } from './schema-sql';

/**
 * ON-DEVICE DATABASE (ADR-026)
 * The diary is a Postgres database (PGlite) kept in this browser's IndexedDB.
 * Nothing in this file talks to a server.
 */

const DATA_DIR = 'idb://no4nails';
const LOCK_NAME = 'no4nails-db';
const LOCK_WAIT_MS = 4000;

/** The diary is already open in another tab or window. Two writers would damage it. */
export class DatabaseInUseError extends Error {
  constructor() {
    super('The diary is already open in another tab or window.');
    this.name = 'DatabaseInUseError';
  }
}

export interface LocalDb {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>;
  exec: (sql: string) => Promise<void>;
  /** Runs everything in `work`, or nothing at all if any step fails. */
  transaction: (
    work: (tx: { query: LocalDb['query']; exec: LocalDb['exec'] }) => Promise<void>
  ) => Promise<void>;
}

let opening: Promise<PGlite> | null = null;

/** Holds an exclusive lock until the page closes. */
async function claimDatabase(): Promise<void> {
  if (!navigator.locks) return;

  await new Promise<void>((resolve, reject) => {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), LOCK_WAIT_MS);

    navigator.locks
      .request(LOCK_NAME, { signal: abort.signal }, () => {
        clearTimeout(timer);
        resolve();
        return new Promise<never>(() => {});
      })
      .catch((error) => {
        reject(abort.signal.aborted ? new DatabaseInUseError() : error);
      });
  });
}

async function openDatabase(): Promise<PGlite> {
  await claimDatabase();
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite(DATA_DIR);
  await db.waitReady;

  // Every statement is "create if missing", so existing data is never touched.
  await db.exec(SCHEMA_SQL);

  const { seedTreatments } = await import('@/lib/constants/seed-treatments');
  await seedTreatments(db);
  return db;
}

/** Opens the diary once per page. Rejects if it cannot be opened. */
export function openLocalDb(): Promise<PGlite> {
  opening ??= openDatabase();
  return opening;
}

const localDb: LocalDb = {
  query: async (sql, params) => (await openLocalDb()).query(sql, params as any[]),
  exec: async (sql) => {
    await (await openLocalDb()).exec(sql);
  },
  transaction: async (work) => {
    const db = await openLocalDb();
    await db.transaction(async (tx) => {
      await work({
        query: (sql, params) => tx.query(sql, params as any[]),
        exec: async (sql) => {
          await tx.exec(sql);
        },
      });
    });
    // PGlite 0.2 saves to storage after single statements but not after a transaction.
    // Without this, closing or reloading straight afterwards loses the whole transaction.
    await db.syncToFs();
  },
};

export function getLocalDb(): LocalDb {
  return localDb;
}
