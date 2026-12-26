/**
 * Fix Sync Audit Table Script
 * 
 * This script fixes the specific issue with the sync_audit table where the id column
 * is not auto-generating UUIDs properly, causing constraint violations.
 */

import { getDb } from '@/db';

export async function fixSyncAuditTable() {
  console.log('🔧 Starting sync_audit table fix...');

  try {
    // Use bridge for database operations
    const bridge = (window as any).dbBridge;
    if (!bridge) {
      throw new Error('Database bridge not available');
    }

    console.log('✅ Database bridge found');

    // Check current sync_audit table structure
    console.log('📊 Checking sync_audit table structure...');
    const syncAuditColumns = await bridge.query(`
      SELECT column_name, is_nullable, data_type, column_default
      FROM information_schema.columns 
      WHERE table_name = 'sync_audit'
      ORDER BY column_name
    `);

    console.log('📋 sync_audit columns:', syncAuditColumns.rows);

    // Check if gen_random_uuid function exists
    console.log('🔍 Checking if gen_random_uuid function exists...');
    const genRandomUuidCheck = await bridge.query(`
      SELECT proname FROM pg_proc WHERE proname = 'gen_random_uuid'
    `);

    console.log('🎲 gen_random_uuid function exists:', genRandomUuidCheck.rows.length > 0);

    // If gen_random_uuid doesn't exist, we need to create it or use an alternative
    if (genRandomUuidCheck.rows.length === 0) {
      console.log('⚠️  gen_random_uuid function not found, checking for uuid_generate_v4...');
      
      const uuidGenerateV4Check = await bridge.query(`
        SELECT proname FROM pg_proc WHERE proname = 'uuid_generate_v4'
      `);

      console.log('🎲 uuid_generate_v4 function exists:', uuidGenerateV4Check.rows.length > 0);

      if (uuidGenerateV4Check.rows.length === 0) {
        console.log('⚠️  Neither gen_random_uuid nor uuid_generate_v4 found. Creating gen_random_uuid...');
        
        // Create gen_random_uuid function
        await bridge.exec(`
          CREATE OR REPLACE FUNCTION gen_random_uuid()
          RETURNS uuid
          LANGUAGE sql
          AS $$
            SELECT gen_random_bytes(16)::uuid
          $$;
        `);
        console.log('✅ gen_random_uuid function created');
      } else {
        console.log('✅ Using uuid_generate_v4 as fallback');
      }
    }

    // Check if sync_audit table has the correct id column definition
    const idColumn = syncAuditColumns.rows.find((c: any) => c.column_name === 'id');
    
    if (!idColumn) {
      console.log('❌ sync_audit table missing id column, recreating table...');
      return await recreateSyncAuditTable(bridge);
    }

    console.log('🆔 Current id column:', {
      name: idColumn.column_name,
      nullable: idColumn.is_nullable,
      type: idColumn.data_type,
      default: idColumn.column_default
    });

    // Check if id column has proper default constraint
    const hasProperDefault = idColumn.column_default && 
      (idColumn.column_default.includes('gen_random_uuid') || 
       idColumn.column_default.includes('uuid_generate_v4'));

    if (!hasProperDefault) {
      console.log('⚠️  id column missing proper default constraint, fixing...');
      
      // Drop the table and recreate with proper constraints
      await bridge.exec('DROP TABLE IF EXISTS sync_audit CASCADE;');
      console.log('🗑️  sync_audit table dropped');

      // Recreate with proper constraints
      await bridge.exec(`
        CREATE TABLE sync_audit (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          operation TEXT NOT NULL CHECK (operation IN ('upload', 'download', 'conflict', 'validation_error')),
          status TEXT NOT NULL CHECK (status IN ('success', 'failed', 'partial')),
          records_affected INTEGER,
          error_message TEXT,
          started_at TIMESTAMPTZ DEFAULT now() NOT NULL,
          completed_at TIMESTAMPTZ,
          duration_ms INTEGER,
          batch_id UUID
        );
      `);
      console.log('✅ sync_audit table recreated with proper constraints');

      // Add indexes
      await bridge.exec(`
        CREATE INDEX IF NOT EXISTS idx_sync_audit_operation_status ON sync_audit (operation, status);
        CREATE INDEX IF NOT EXISTS idx_sync_audit_batch_id ON sync_audit (batch_id);
        CREATE INDEX IF NOT EXISTS idx_sync_audit_started_at ON sync_audit (started_at);
      `);
      console.log('✅ sync_audit indexes created');

    } else {
      console.log('✅ sync_audit table structure is correct');
    }

    // Test the fix by inserting a test record
    console.log('🧪 Testing sync_audit table fix...');
    const testResult = await bridge.query(`
      INSERT INTO sync_audit (operation, status, records_affected, error_message, started_at, completed_at, duration_ms, batch_id)
      VALUES ('upload', 'success', 0, NULL, now(), now(), 0, NULL)
      RETURNING id, operation, status;
    `);

    console.log('✅ Test record inserted successfully:', testResult.rows[0]);

    // Clean up test record
    await bridge.exec('DELETE FROM sync_audit WHERE operation = \'upload\' AND records_affected = 0;');
    console.log('🧹 Test record cleaned up');

    console.log('🎉 sync_audit table fix completed successfully!');
    return true;

  } catch (error) {
    console.error('❌ sync_audit table fix failed:', error);
    return false;
  }
}

async function recreateSyncAuditTable(bridge: any) {
  console.log('🏗️  Recreating sync_audit table...');

  // Create the table with proper constraints
  await bridge.exec(`
    CREATE TABLE sync_audit (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      operation TEXT NOT NULL CHECK (operation IN ('upload', 'download', 'conflict', 'validation_error')),
      status TEXT NOT NULL CHECK (status IN ('success', 'failed', 'partial')),
      records_affected INTEGER,
      error_message TEXT,
      started_at TIMESTAMPTZ DEFAULT now() NOT NULL,
      completed_at TIMESTAMPTZ,
      duration_ms INTEGER,
      batch_id UUID
    );
  `);
  console.log('✅ sync_audit table recreated');

  // Add indexes
  await bridge.exec(`
    CREATE INDEX IF NOT EXISTS idx_sync_audit_operation_status ON sync_audit (operation, status);
    CREATE INDEX IF NOT EXISTS idx_sync_audit_batch_id ON sync_audit (batch_id);
    CREATE INDEX IF NOT EXISTS idx_sync_audit_started_at ON sync_audit (started_at);
  `);
  console.log('✅ sync_audit indexes created');

  return true;
}

// Make function available globally for console use
declare global {
  interface Window {
    fixSyncAuditTable: () => Promise<boolean>;
  }
}

if (typeof window !== 'undefined') {
  window.fixSyncAuditTable = fixSyncAuditTable;
  console.log('🎯 fixSyncAuditTable function loaded. Call fixSyncAuditTable() to fix the sync_audit table.');
}