import { type PgliteDatabase, drizzle } from 'drizzle-orm/pglite';
import * as schema from './schema';

/**
 * DB INITIALIZER
 * Location: src/db/index.ts
 * Authority: ADR 014 (PGlite Persistence)
 * Uses file-backed database via Electron's dbBridge for persistent storage
 * * ALIGNMENT: 
 * - ADR 012: Ensures service_duration_minutes is persisted for drift prevention.
 * - Step 3: Enforces snake_case naming and metadata timestamps.
 */

export async function getDb() {
  if (typeof window === 'undefined') return null;

  console.log('[TNR-DEBUG] getDb: Using Electron dbBridge backend');

  const bridge = (window as any).dbBridge;
  if (!bridge) {
    console.error('[TNR-ERROR] dbBridge is not available on window');
    return null;
  }

  // Run schema + migration once per app start
  const { SCHEMA_SQL } = await import('./schema-sql');
  const { MIGRATION_SQL } = await import('./local-migration');

  await bridge.exec(SCHEMA_SQL);
  await bridge.exec(MIGRATION_SQL);

  const { seedTreatments } = await import('@/lib/constants/seed-treatments');
  await seedTreatments({
    exec: bridge.exec,
    query: bridge.query,
  } as any);

  // If you want Drizzle, you'll need to wrap bridge in a PGlite-like adapter.
  // For now, you can keep using your existing drizzle(client, { schema }) once you adapt it.
  return null;
}
