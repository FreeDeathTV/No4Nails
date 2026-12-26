/**
 * Apply Sync Audit Fix Script
 * 
 * This script applies the sync_audit table fix through the existing database bridge
 * that's used by the sync process. It runs the fix automatically when the app starts.
 */

import { getDb } from '@/db';

export async function applySyncAuditFix() {
  console.log('🔧 Applying sync_audit table fix through database bridge...');

  try {
    // Use the existing database bridge that's used by sync operations
    const bridge = (window as any).dbBridge;
    if (!bridge) {
      console.warn('⚠️  Database bridge not available, skipping sync_audit fix');
      return false;
    }

    console.log('✅ Database bridge found, applying fix...');

    // Check if gen_random_uuid function exists
    console.log('🔍 Checking for gen_random_uuid function...');
    let genRandomUuidExists = false;
    
    try {
      const result = await bridge.query(`
        SELECT proname FROM pg_proc WHERE proname = 'gen_random_uuid'
      `);
      genRandomUuidExists = result.rows.length > 0;
    } catch (error) {
      console.log('⚠️  Could not check for gen_random_uuid function:', error instanceof Error ? error.message : 'Unknown error');
    }

    if (!genRandomUuidExists) {
      console.log('⚠️  gen_random_uuid function not found, creating it...');
      
      try {
        // Try to create the function
        await bridge.exec(`
          CREATE OR REPLACE FUNCTION gen_random_uuid()
          RETURNS uuid
          LANGUAGE sql
          AS $$
            SELECT gen_random_bytes(16)::uuid
          $$;
        `);
        console.log('✅ gen_random_uuid function created');
      } catch (error) {
        console.log('⚠️  Could not create gen_random_uuid function:', error instanceof Error ? error.message : 'Unknown error');
        
        // Try alternative approach - use uuid_generate_v4 if available
        try {
          const uuidGenerateV4Check = await bridge.query(`
            SELECT proname FROM pg_proc WHERE proname = 'uuid_generate_v4'
          `);
          
          if (uuidGenerateV4Check.rows.length > 0) {
            console.log('✅ Using uuid_generate_v4 as fallback');
            
            // Create gen_random_uuid as an alias
            await bridge.exec(`
              CREATE OR REPLACE FUNCTION gen_random_uuid()
              RETURNS uuid
              LANGUAGE sql
              AS $$
                SELECT uuid_generate_v4()
              $$;
            `);
            console.log('✅ gen_random_uuid function created as uuid_generate_v4 alias');
          } else {
            console.log('⚠️  Neither gen_random_uuid nor uuid_generate_v4 available');
            
            // Create a simple UUID generator using random bytes
            await bridge.exec(`
              CREATE OR REPLACE FUNCTION gen_random_uuid()
              RETURNS uuid
              LANGUAGE sql
              AS $$
                SELECT 
                  (lpad(to_hex((random() * 4294967296)::bigint), 8, '0') ||
                   lpad(to_hex((random() * 65536)::bigint), 4, '0') ||
                   lpad(to_hex(((random() * 4096)::bigint | 16384)), 4, '0') ||
                   lpad(to_hex(((random() * 16384)::bigint | 32768)), 4, '0') ||
                   lpad(to_hex((random() * 4294967296)::bigint), 8, '0') ||
                   lpad(to_hex((random() * 65536)::bigint), 4, '0'))::uuid
              $$;
            `);
            console.log('✅ gen_random_uuid function created with custom implementation');
          }
        } catch (error2) {
          console.error('❌ Could not create any UUID generation function:', error2 instanceof Error ? error2.message : 'Unknown error');
          return false;
        }
      }
    } else {
      console.log('✅ gen_random_uuid function already exists');
    }

    // Now fix the sync_audit table
    console.log('🔧 Fixing sync_audit table structure...');
    
    // Drop the table if it exists
    try {
      await bridge.exec('DROP TABLE IF EXISTS sync_audit CASCADE;');
      console.log('🗑️  Existing sync_audit table dropped');
    } catch (error) {
      console.log('⚠️  Could not drop existing sync_audit table:', error instanceof Error ? error.message : 'Unknown error');
    }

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
    console.log('✅ sync_audit table created with proper constraints');

    // Add indexes
    await bridge.exec(`
      CREATE INDEX IF NOT EXISTS idx_sync_audit_operation_status ON sync_audit (operation, status);
      CREATE INDEX IF NOT EXISTS idx_sync_audit_batch_id ON sync_audit (batch_id);
      CREATE INDEX IF NOT EXISTS idx_sync_audit_started_at ON sync_audit (started_at);
    `);
    console.log('✅ sync_audit indexes created');

    // Test the fix
    console.log('🧪 Testing the fix...');
    const testResult = await bridge.query(`
      INSERT INTO sync_audit (operation, status, records_affected, error_message, started_at, completed_at, duration_ms, batch_id)
      VALUES ('upload', 'success', 0, NULL, now(), now(), 0, NULL)
      RETURNING id, operation, status;
    `);

    console.log('✅ Test record inserted successfully:', testResult.rows[0]);

    // Clean up test record
    await bridge.exec('DELETE FROM sync_audit WHERE operation = \'upload\' AND records_affected = 0;');
    console.log('🧹 Test record cleaned up');

    console.log('🎉 Sync audit fix completed successfully!');
    console.log('💡 The sync_audit table now has proper UUID auto-generation');
    return true;

  } catch (error) {
    console.error('❌ Sync audit fix failed:', error);
    return false;
  }
}

// Auto-apply the fix when the script loads
if (typeof window !== 'undefined') {
  // Wait a bit for the database bridge to be available
  setTimeout(async () => {
    console.log('🎯 Auto-applying sync_audit fix...');
    const success = await applySyncAuditFix();
    if (success) {
      console.log('✅ Sync audit fix applied successfully');
    } else {
      console.log('⚠️  Sync audit fix could not be applied automatically');
    }
  }, 2000);
}