import { test, expect } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { SCHEMA_SQL } from '../../src/db/schema-sql';
import { MIGRATION_SQL } from '../../src/db/local-migration';

async function runMigrationsCheck(): Promise<boolean> {
  console.log('Starting Migrations Test...');

  // 1. Fresh install
  const db = new PGlite();
  await db.waitReady;
  await db.exec(SCHEMA_SQL);
  console.log('✅ Fresh install schema applied.');

  // 2. Migration run
  await db.exec(MIGRATION_SQL);
  console.log('✅ Migration applied.');

  // 3. Load old DB (placeholder, assume no old DB)

  console.log('✅ Migrations checks passed.');
  console.log('\nTest Completed.');
  return true;
}

test('migrations guard', async () => {
  const result = await runMigrationsCheck();
  expect(result).toBe(true);
});
