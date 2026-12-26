/**
 * Console Diagnostic Script
 * 
 * This script can be run directly in the browser console to diagnose database issues.
 * 
 * Usage: Copy and paste this script into your browser console, then call runConsoleDiagnostic()
 */

declare global {
  interface Window {
    runConsoleDiagnostic: () => Promise<void>;
    repairConsoleSchema: () => Promise<void>;
  }
}

export function initConsoleDiagnostic() {
  window.runConsoleDiagnostic = async function() {
    console.log('🔍 Starting database diagnostic...');
    
    try {
      // Check if database bridge is available
      const bridge = (window as any).dbBridge;
      if (!bridge) {
        console.error('❌ Database bridge not available');
        return;
      }
      console.log('✅ Database bridge found');

      // Check existing tables
      const tablesResult = await bridge.query(`
        SELECT table_name
        FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name NOT LIKE 'pg_%'
        AND table_name NOT LIKE 'sql_%'
        ORDER BY table_name
      `);

      const tables = tablesResult.rows?.map((row: any) => row.table_name) || [];
      console.log('📋 Found tables:', tables);

      // Expected tables from schema v2.4
      const expectedTables = [
        'clients',
        'treatments', 
        'colours',
        'settings',
        'db_version',
        'appointments',
        'appointment_treatments',
        'appointment_notes',
        'client_notes',
        'appointment_colours',
        'sync_state',
        'sync_log',
        'sync_audit',
        'sync_log_cloud'
      ];

      const missingTables = expectedTables.filter(table => !tables.includes(table));
      console.log('❌ Missing tables:', missingTables);

      // Check sync tables specifically
      const syncTables = ['sync_state', 'sync_log', 'sync_audit', 'sync_log_cloud'];
      const syncTablesOk = syncTables.every(table => tables.includes(table));
      console.log('🔄 Sync tables OK:', syncTablesOk);

      // Check sync_audit table structure
      if (tables.includes('sync_audit')) {
        const syncAuditColumns = await bridge.query(`
          SELECT column_name, is_nullable, data_type
          FROM information_schema.columns 
          WHERE table_name = 'sync_audit'
          ORDER BY column_name
        `);
        
        const columns = syncAuditColumns.rows || [];
        console.log('📊 sync_audit columns:', columns);

        const hasId = columns.some((c: any) => c.column_name === 'id' && c.is_nullable === 'NO');
        const hasOperation = columns.some((c: any) => c.column_name === 'operation');
        const hasStatus = columns.some((c: any) => c.column_name === 'status');
        
        console.log('🆔 sync_audit.id exists and not nullable:', hasId);
        console.log('📝 sync_audit.operation exists:', hasOperation);
        console.log('✅ sync_audit.status exists:', hasStatus);

        if (!hasId) {
          console.error('❌ sync_audit table missing id column or id column is nullable');
        }
        if (!hasOperation) {
          console.error('❌ sync_audit table missing operation column');
        }
        if (!hasStatus) {
          console.error('❌ sync_audit table missing status column');
        }
      } else {
        console.error('❌ sync_audit table does not exist');
      }

      // Summary
      if (missingTables.length === 0 && syncTablesOk) {
        console.log('🎉 Database schema is healthy and complete!');
      } else {
        console.log('⚠️  Database schema issues detected. Consider running repair.');
      }

    } catch (error) {
      console.error('❌ Diagnostic failed:', error);
    }
  };

  window.repairConsoleSchema = async function() {
    console.log('🔧 Starting database schema repair...');
    
    try {
      const bridge = (window as any).dbBridge;
      if (!bridge) {
        console.error('❌ Database bridge not available');
        return;
      }

      // Drop all tables in reverse dependency order
      console.log('🗑️  Dropping existing tables...');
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
      
      await bridge.exec(dropTablesSQL);
      console.log('✅ Existing tables dropped successfully');

      // Create fresh schema
      console.log('🏗️  Creating fresh schema...');
      const { SCHEMA_SQL } = await import('@/db/schema-sql');
      await bridge.exec(SCHEMA_SQL);
      console.log('✅ Schema created successfully');

      // Seed treatments
      console.log('🌱 Seeding default treatments...');
      const { seedTreatments } = await import('@/lib/constants/seed-treatments');
      await seedTreatments({
        exec: bridge.exec,
        query: bridge.query,
      } as any);
      console.log('✅ Treatments seeded successfully');

      console.log('🎉 Database schema repair completed successfully!');
      console.log('🔄 Please refresh the page to see the changes.');

    } catch (error) {
      console.error('❌ Repair failed:', error);
    }
  };

  console.log('🎯 Console diagnostic functions loaded!');
  console.log('📋 Call runConsoleDiagnostic() to run diagnostic');
  console.log('🔧 Call repairConsoleSchema() to repair schema');
}

// Auto-initialize when script loads
if (typeof window !== 'undefined') {
  initConsoleDiagnostic();
}