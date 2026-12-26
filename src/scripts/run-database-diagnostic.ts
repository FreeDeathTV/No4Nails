/**
 * Database Diagnostic Script
 * 
 * This script can be run to diagnose database schema issues.
 * It checks the current state of your database and provides repair options.
 * 
 * Usage: Import and call runDatabaseDiagnostic() from any component
 */

import { getDb } from '@/db';

interface DiagnosticResult {
  success: boolean;
  message: string;
  tables: string[];
  missingTables: string[];
  syncTablesOk: boolean;
  errors: string[];
}

export async function runDatabaseDiagnostic(): Promise<DiagnosticResult> {
  const result: DiagnosticResult = {
    success: false,
    message: '',
    tables: [],
    missingTables: [],
    syncTablesOk: false,
    errors: []
  };

  try {
    // Check if we're in a browser environment
    if (typeof window === 'undefined') {
      result.message = 'Database diagnostic can only run in browser environment';
      return result;
    }

    // Check if database bridge is available
    const bridge = (window as any).dbBridge;
    if (!bridge) {
      result.message = 'Database bridge not available';
      result.errors.push('dbBridge is not available on window object');
      return result;
    }

    // Check existing tables
    const tablesResult = await bridge.query(`
      SELECT table_name
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_name NOT LIKE 'pg_%'
      AND table_name NOT LIKE 'sql_%'
      ORDER BY table_name
    `);

    result.tables = tablesResult.rows?.map((row: any) => row.table_name) || [];
    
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

    result.missingTables = expectedTables.filter(table => !result.tables.includes(table));
    
    // Check sync tables specifically
    const syncTables = ['sync_state', 'sync_log', 'sync_audit', 'sync_log_cloud'];
    result.syncTablesOk = syncTables.every(table => result.tables.includes(table));

    // Check sync_audit table structure
    if (result.tables.includes('sync_audit')) {
      const syncAuditColumns = await bridge.query(`
        SELECT column_name, is_nullable, data_type
        FROM information_schema.columns 
        WHERE table_name = 'sync_audit'
        ORDER BY column_name
      `);
      
      const columns = syncAuditColumns.rows || [];
      const hasId = columns.some((c: any) => c.column_name === 'id' && c.is_nullable === 'NO');
      const hasOperation = columns.some((c: any) => c.column_name === 'operation');
      const hasStatus = columns.some((c: any) => c.column_name === 'status');
      
      if (!hasId) {
        result.errors.push('sync_audit table missing id column or id column is nullable');
      }
      if (!hasOperation) {
        result.errors.push('sync_audit table missing operation column');
      }
      if (!hasStatus) {
        result.errors.push('sync_audit table missing status column');
      }
    } else {
      result.errors.push('sync_audit table does not exist');
    }

    // Determine success and message
    if (result.missingTables.length === 0 && result.errors.length === 0) {
      result.success = true;
      result.message = 'Database schema is healthy and complete';
    } else {
      result.message = `Database schema issues detected: ${result.missingTables.length} missing tables, ${result.errors.length} structural issues`;
    }

  } catch (error) {
    result.message = `Diagnostic failed: ${error instanceof Error ? error.message : 'Unknown error'}`;
    result.errors.push(error instanceof Error ? error.message : 'Unknown error');
  }

  return result;
}

export async function repairDatabaseSchema(): Promise<{ success: boolean; message: string }> {
  try {
    if (typeof window === 'undefined') {
      return { success: false, message: 'Repair can only run in browser environment' };
    }

    const bridge = (window as any).dbBridge;
    if (!bridge) {
      return { success: false, message: 'Database bridge not available' };
    }

    console.log('[TNR-DEBUG] Starting database schema repair...');

    // Drop all tables in reverse dependency order
    console.log('[TNR-DEBUG] Dropping existing tables...');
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
    console.log('[TNR-DEBUG] Existing tables dropped successfully');

    // Create fresh schema
    console.log('[TNR-DEBUG] Creating fresh schema...');
    const { SCHEMA_SQL } = await import('@/db/schema-sql');
    await bridge.exec(SCHEMA_SQL);
    console.log('[TNR-DEBUG] Schema created successfully');

    // Seed treatments
    console.log('[TNR-DEBUG] Seeding default treatments...');
    const { seedTreatments } = await import('@/lib/constants/seed-treatments');
    await seedTreatments({
      exec: bridge.exec,
      query: bridge.query,
    } as any);
    console.log('[TNR-DEBUG] Treatments seeded successfully');

    return { 
      success: true, 
      message: 'Database schema repair completed successfully. Please refresh the page.' 
    };

  } catch (error) {
    return {
      success: false,
      message: `Repair failed: ${error instanceof Error ? error.message : 'Unknown error'}`
    };
  }
}

// Auto-run diagnostic on import (for debugging)
if (typeof window !== 'undefined') {
  // Only run if explicitly requested to avoid interfering with normal operation
  console.log('[TNR-DEBUG] Database diagnostic functions loaded. Call runDatabaseDiagnostic() to run diagnostic.');
}