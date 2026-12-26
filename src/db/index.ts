import { type PgliteDatabase, drizzle } from 'drizzle-orm/pglite';
import * as schema from './schema';
import { getDatabaseType, isElectronEnvironment } from '@/lib/environment';
import { supabase } from '@/lib/supabase/client';

/**
 * DB INITIALIZER
 * Location: src/db/index.ts
 * Authority: ADR 014 (PGlite Persistence)
 * Uses file-backed database via Electron's dbBridge for persistent storage
 * * ALIGNMENT: 
 * - ADR 012: Ensures service_duration_minutes is persisted for drift prevention.
 * - Step 3: Enforces snake_case naming and metadata timestamps.
 */

// Global flag to track if schema has been initialized
let schemaInitialized = false;

// Make initializeSchema available globally for settings store
if (typeof window !== 'undefined') {
  (window as any).initializeSchema = initializeSchema;
}

export async function initializeSchema() {
  if (typeof window === 'undefined') return;

  const dbType = getDatabaseType();
  
  // For localhost development (Supabase), schema is managed in the cloud
  if (dbType === 'supabase') {
    console.log('[TNR-DEBUG] Skipping schema initialization for Supabase environment');
    return;
  }

  // For Electron environment (PGLite), initialize local schema
  if (dbType === 'pglite') {
    const bridge = (window as any).dbBridge;
    if (!bridge) {
      console.error('[TNR-ERROR] dbBridge is not available on window');
      return;
    }

    // Only run schema initialization once
    if (schemaInitialized) {
      console.log('[TNR-DEBUG] Schema already initialized, skipping...');
      return;
    }

    console.log('[TNR-DEBUG] Initializing PGLite database schema...');

    try {
      // Check if this is a fresh database (no tables exist)
      const result = await bridge.query(`
        SELECT COUNT(*) as table_count 
        FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name NOT LIKE 'pg_%'
        AND table_name NOT LIKE 'sql_%'
      `);

      const isFreshDatabase = parseInt(result.rows[0].table_count) === 0;
      console.log('[TNR-DEBUG] Database freshness check:', { isFreshDatabase, tableCount: result.rows[0].table_count });

      if (isFreshDatabase) {
        // Fresh database - just run the schema SQL
        console.log('[TNR-DEBUG] Fresh database detected, running schema SQL only...');
        const { SCHEMA_SQL } = await import('./schema-sql');
        
        console.log('[TNR-DEBUG] Executing schema SQL...');
        await bridge.exec(SCHEMA_SQL);
        console.log('[TNR-DEBUG] Schema SQL executed successfully');
      } else {
        // Existing database - check if it needs migration
        console.log('[TNR-DEBUG] Existing database detected, checking schema version...');
        
        // Check if the schema is already v2.4 (has the correct tables)
        const schemaCheck = await bridge.query(`
          SELECT 
            EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'sync_log') as has_sync_log,
            EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'appointments' AND column_name = 'is_personal') as has_is_personal,
            EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'client_notes' AND column_name = 'appointment_id') as has_appointment_id
        `);
        
        const hasCorrectSchema = schemaCheck.rows[0].has_sync_log && 
                                schemaCheck.rows[0].has_is_personal && 
                                schemaCheck.rows[0].has_appointment_id;
        
        console.log('[TNR-DEBUG] Schema version check:', {
          hasSyncLog: schemaCheck.rows[0].has_sync_log,
          hasIsPersonal: schemaCheck.rows[0].has_is_personal,
          hasAppointmentId: schemaCheck.rows[0].has_appointment_id,
          hasCorrectSchema
        });

        if (hasCorrectSchema) {
          // Schema is already v2.4, just run the schema SQL to ensure everything is in place
          console.log('[TNR-DEBUG] Schema v2.4 detected, running schema SQL only...');
          const { SCHEMA_SQL } = await import('./schema-sql');
          
          console.log('[TNR-DEBUG] Executing schema SQL...');
          await bridge.exec(SCHEMA_SQL);
          console.log('[TNR-DEBUG] Schema SQL executed successfully');
        } else {
          // Schema needs migration - drop all tables and recreate
          console.log('[TNR-DEBUG] Schema needs migration, dropping existing tables...');
          
          // Drop all tables in reverse dependency order
          const dropTablesSQL = `
            DROP TABLE IF EXISTS appointment_colours CASCADE;
            DROP TABLE IF EXISTS appointment_notes CASCADE;
            DROP TABLE IF EXISTS appointment_treatments CASCADE;
            DROP TABLE IF EXISTS client_notes CASCADE;
            DROP TABLE IF EXISTS appointments CASCADE;
            DROP TABLE IF EXISTS sync_log_cloud CASCADE;
            DROP TABLE IF EXISTS sync_audit CASCADE;
            DROP TABLE IF EXISTS sync_log CASCADE;
            DROP TABLE IF EXISTS sync_state CASCADE;
            DROP TABLE IF EXISTS db_version CASCADE;
            DROP TABLE IF EXISTS treatments CASCADE;
            DROP TABLE IF EXISTS colours CASCADE;
            DROP TABLE IF EXISTS settings CASCADE;
            DROP TABLE IF EXISTS clients CASCADE;
          `;
          
          console.log('[TNR-DEBUG] Dropping existing tables...');
          await bridge.exec(dropTablesSQL);
          console.log('[TNR-DEBUG] Existing tables dropped successfully');
          
          // Now run the schema SQL
          console.log('[TNR-DEBUG] Running schema SQL...');
          const { SCHEMA_SQL } = await import('./schema-sql');
          await bridge.exec(SCHEMA_SQL);
          console.log('[TNR-DEBUG] Schema SQL executed successfully');
        }
      }

      const { seedTreatments } = await import('@/lib/constants/seed-treatments');
      console.log('[TNR-DEBUG] Seeding treatments...');
      await seedTreatments({
        exec: bridge.exec,
        query: bridge.query,
      } as any);
      console.log('[TNR-DEBUG] Treatments seeded successfully');

      schemaInitialized = true;
      console.log('[TNR-DEBUG] Database schema initialization completed');
    } catch (error) {
      console.error('[TNR-ERROR] Schema initialization failed:', error);
      throw error;
    }
  }
}

export async function getDb() {
  if (typeof window === 'undefined') return null;

  const dbType = getDatabaseType();
  
  // For localhost development (Supabase), return null to use Supabase client directly
  if (dbType === 'supabase') {
    console.log('[TNR-DEBUG] getDb: Using Supabase client for localhost environment');
    return null;
  }

  // For Electron environment (PGLite), use dbBridge
  if (dbType === 'pglite') {
    console.log('[TNR-DEBUG] getDb: Using Electron dbBridge backend');

    const bridge = (window as any).dbBridge;
    if (!bridge) {
      console.error('[TNR-ERROR] dbBridge is not available on window');
      return null;
    }

    // Ensure schema is initialized before returning
    await initializeSchema();

    // If you want Drizzle, you'll need to wrap bridge in a PGlite-like adapter.
    // For now, you can keep using your existing drizzle(client, { schema }) once you adapt it.
    return null;
  }

  // Unknown environment
  console.warn('[TNR-WARN] getDb: Unknown database type, returning null');
  return null;
}

/**
 * Get the appropriate database adapter based on environment
 */
export function getDatabaseAdapter() {
  const dbType = getDatabaseType();
  
  if (dbType === 'supabase') {
    // For localhost development, use Supabase client directly
    return {
      query: async (sql: string) => {
        throw new Error('Direct SQL queries not supported in Supabase adapter');
      },
      exec: async (sql: string) => {
        throw new Error('Direct SQL execution not supported in Supabase adapter');
      },
      client: supabase
    };
  }
  
  if (dbType === 'pglite') {
    // For Electron environment, use dbBridge
    const bridge = (window as any).dbBridge;
    if (!bridge) {
      throw new Error('Database bridge not available in Electron environment');
    }
    return {
      query: bridge.query,
      exec: bridge.exec,
      client: null
    };
  }
  
  throw new Error(`Unsupported database type: ${dbType}`);
}
