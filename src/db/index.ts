import { type PgliteDatabase, drizzle } from 'drizzle-orm/pglite';
import * as schema from './schema';

/**
 * DB INITIALIZER
 * Location: src/db/index.ts
 * Authority: ADR 014 (PGlite Persistence)
 * Uses idb:// for persistent IndexedDB storage (PGlite 0.2.12)
 * Note: Reverted from opfs-ahp:// because SyncAccessHandle is not available on Main Thread.
 * * ALIGNMENT: 
 * - ADR 012: Ensures service_duration_minutes is persisted for drift prevention.
 * - Step 3: Enforces snake_case naming and metadata timestamps.
 */

let db: PgliteDatabase<typeof schema> | null = null;
let initPromise: Promise<PgliteDatabase<typeof schema>> | null = null;

export async function getDb() {
  if (typeof window === 'undefined') return null;

  console.log('[TNR-DEBUG] getDb: Called, checking existing db...');
  
  if (db) {
    console.log('[TNR-DEBUG] getDb: Returning existing db instance');
    return db;
  }
  if (initPromise) {
    console.log('[TNR-DEBUG] getDb: Returning existing init promise');
    return initPromise;
  }

  console.log('[TNR-DEBUG] getDb: Starting new database initialization...');

  initPromise = (async () => {
    try {
      console.log('[TNR-DEBUG] getDb: Importing PGlite...');
      const { PGlite } = await import('@electric-sql/pglite');
      console.log('[TNR-DEBUG] getDb: PGlite imported successfully');

      if (!(window as any).__pglite_client) {
        console.log('[TNR-DEBUG] getDb: Creating new PGlite client...');
        // Use idb:// backend for Main Thread compatibility
        // opfs-ahp:// requires Worker + SyncAccessHandle
        (window as any).__pglite_client = new PGlite('idb://nail-room-db');
        console.log('[TNR-DEBUG] getDb: PGlite client created');
      }

      const client = (window as any).__pglite_client;
      console.log('[TNR-DEBUG] getDb: Waiting for client to be ready...');
      await client.waitReady;
      console.log('[TNR-DEBUG] getDb: Client ready');

      // SCHEMA INITIALIZATION
      console.log('[TNR-DEBUG] getDb: Importing schema SQL...');
      const { SCHEMA_SQL } = await import('./schema-sql');
      console.log('[TNR-DEBUG] getDb: Executing schema SQL...');
      await client.exec(SCHEMA_SQL);
      console.log('[TNR-DEBUG] getDb: Schema SQL executed successfully');

      // MIGRATION APPLICATION (v2.4)
      console.log('[TNR-DEBUG] getDb: Importing migration SQL...');
      const { MIGRATION_SQL } = await import('./local-migration');
      console.log('[TNR-DEBUG] getDb: Executing migration SQL...');
      await client.exec(MIGRATION_SQL);
      console.log('Local migration v2.4 applied successfully');

      // DIAGNOSTIC: Check if sync tables exist and create if missing
      try {
        console.log('[TNR-DEBUG] getDb: Checking sync tables...');
        const syncTables = ['sync_log', 'sync_audit', 'sync_state', 'sync_log_cloud'];
        for (const table of syncTables) {
          const result = await client.query(`SELECT to_regclass('public.${table}') as exists`);
          if (!result.rows[0].exists) {
            console.warn(`[TNR-WARN] Sync table ${table} missing, recreating...`);
            // Re-run the schema SQL to ensure sync tables are created
            await client.exec(SCHEMA_SQL);
            break;
          }
        }
        console.log('[TNR-DEBUG] getDb: Sync tables check completed');
      } catch (error) {
        console.warn('[TNR-WARN] Failed to verify sync tables:', error);
      }

      // SEED TREATMENTS (ADR-012)
      console.log('[TNR-DEBUG] getDb: Seeding treatments...');
      const { seedTreatments } = await import('@/lib/constants/seed-treatments');
      // Pass the PGlite client directly to avoid circular dependency
      await seedTreatments(client);
      console.log('[TNR-DEBUG] getDb: Treatments seeded successfully');

      console.log('[TNR-DEBUG] getDb: Creating drizzle instance...');
      db = drizzle(client, { schema });
      console.log('[TNR-DEBUG] getDb: Database initialization completed successfully');
      return db;
    } catch (error) {
      console.error('[TNR-ERROR] getDb: Database initialization failed:', error);
      throw new Error(`Database initialization failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  })();

  console.log('[TNR-DEBUG] getDb: Returning init promise...');
  return initPromise;
}

export { db };
