/**
 * Database Schema Diagnostic Component
 * 
 * This component helps diagnose database schema issues by checking:
 * 1. Which tables exist in the local database
 * 2. Schema version and migration status
 * 3. Sync table structure and constraints
 * 4. Provides manual repair options
 */

'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { 
  Database, 
  RefreshCw, 
  AlertTriangle, 
  CheckCircle,
  Terminal,
  DatabaseBackup,
  Monitor,
  Globe
} from 'lucide-react';
import { isElectronEnvironment } from '@/lib/environment';

interface TableInfo {
  table_name: string;
  column_count: number;
  has_id: boolean;
  has_timestamps: boolean;
}

interface SchemaStatus {
  tables: TableInfo[];
  missing_tables: string[];
  schema_version: string;
  sync_tables_ok: boolean;
  error?: string;
}

export function DbSchemaDiagnostic() {
  const [status, setStatus] = useState<SchemaStatus | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [repairStatus, setRepairStatus] = useState<string>('');
  const [isElectron, setIsElectron] = useState(false);

  useEffect(() => {
    setIsElectron(isElectronEnvironment());
  }, []);

  const checkSchema = async () => {
    setIsChecking(true);
    setRepairStatus('');
    
    try {
      // Use bridge for database operations (only in Electron)
      if (!isElectron) {
        throw new Error('Schema diagnostic only available in Electron environment');
      }

      const bridge = (window as any).dbBridge;
      if (!bridge) {
        throw new Error('Database bridge not available');
      }

      // Check existing tables
      const tablesResult = await bridge.query(`
        SELECT 
          table_name,
          COUNT(*) as column_count,
          BOOL_OR(column_name = 'id') as has_id,
          BOOL_OR(column_name IN ('created_at', 'updated_at')) as has_timestamps
        FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name NOT LIKE 'pg_%'
        AND table_name NOT LIKE 'sql_%'
        GROUP BY table_name
        ORDER BY table_name
      `);

      const tables: TableInfo[] = tablesResult.rows || [];
      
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

      const existingTables = new Set(tables.map(t => t.table_name));
      const missingTables = expectedTables.filter(t => !existingTables.has(t));

      // Check sync tables specifically
      const syncTables = ['sync_state', 'sync_log', 'sync_audit', 'sync_log_cloud'];
      const syncTablesOk = syncTables.every(table => existingTables.has(table));

      // Check sync_audit table structure specifically
      let syncAuditOk = false;
      if (existingTables.has('sync_audit')) {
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
        syncAuditOk = hasId && hasOperation && hasStatus;
      }

      setStatus({
        tables,
        missing_tables: missingTables,
        schema_version: 'v2.4',
        sync_tables_ok: syncTablesOk && syncAuditOk
      });

    } catch (error) {
      setStatus({
        tables: [],
        missing_tables: [],
        schema_version: 'unknown',
        sync_tables_ok: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    } finally {
      setIsChecking(false);
    }
  };

  const repairSchema = async () => {
    setRepairStatus('Starting schema repair...');
    
    try {
      const bridge = (window as any).dbBridge;
      if (!bridge) {
        throw new Error('Database bridge not available');
      }

      setRepairStatus('Dropping existing tables...');
      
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
      
      await bridge.exec(dropTablesSQL);
      setRepairStatus('Existing tables dropped successfully');

      setRepairStatus('Creating fresh schema...');
      
      // Import and execute schema SQL
      const { SCHEMA_SQL } = await import('@/db/schema-sql');
      await bridge.exec(SCHEMA_SQL);
      setRepairStatus('Schema created successfully');

      setRepairStatus('Seeding default treatments...');
      
      // Seed treatments
      const { seedTreatments } = await import('@/lib/constants/seed-treatments');
      await seedTreatments({
        exec: bridge.exec,
        query: bridge.query,
      } as any);
      setRepairStatus('Treatments seeded successfully');

      setRepairStatus('Schema repair completed! Please refresh the page.');

      // Re-check schema after repair
      setTimeout(checkSchema, 1000);

    } catch (error) {
      setRepairStatus(`Repair failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  useEffect(() => {
    checkSchema();
  }, []);

  if (!status) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <Database className="mx-auto h-12 w-12 text-gray-400" />
          <p className="mt-2 text-sm text-gray-500">Checking database schema...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <Database className="h-6 w-6 text-blue-600" />
          <h1 className="text-2xl font-bold">Database Schema Diagnostic</h1>
        </div>
        <Button onClick={checkSchema} disabled={isChecking}>
          <RefreshCw className={`mr-2 h-4 w-4 ${isChecking ? 'animate-spin' : ''}`} />
          {isChecking ? 'Checking...' : 'Refresh Status'}
        </Button>
      </div>

      {status.error && (
        <div className="bg-red-50 border border-red-200 rounded p-4">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="h-4 w-4 text-red-600" />
            <span className="font-semibold text-red-600">Error</span>
          </div>
          <p className="mt-1 text-red-700">{status.error}</p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Schema Overview</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">Schema Version:</span>
                <Badge variant="secondary">{status.schema_version}</Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">Total Tables:</span>
                <Badge variant="outline">{status.tables.length}</Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">Missing Tables:</span>
                <Badge variant={status.missing_tables.length === 0 ? "default" : "destructive"}>
                  {status.missing_tables.length}
                </Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">Sync Tables:</span>
                <Badge variant={status.sync_tables_ok ? "default" : "destructive"}>
                  {status.sync_tables_ok ? 'OK' : 'Missing/Invalid'}
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Sync Tables Status</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {['sync_state', 'sync_log', 'sync_audit', 'sync_log_cloud'].map(table => {
                const tableInfo = status.tables.find(t => t.table_name === table);
                const exists = !!tableInfo;
                const hasId = tableInfo?.has_id || false;
                
                return (
                  <div key={table} className="flex items-center justify-between p-2 bg-gray-50 rounded">
                    <div className="flex items-center space-x-2">
                      {exists ? (
                        <CheckCircle className="h-4 w-4 text-green-500" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 text-red-500" />
                      )}
                      <span className="font-mono text-sm">{table}</span>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-gray-500">
                        {exists ? 'Exists' : 'Missing'}
                      </div>
                      {exists && (
                        <div className="text-xs text-gray-500">
                          ID: {hasId ? 'OK' : 'Missing'}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Table Details</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-64 overflow-auto">
            <div className="space-y-2">
              {status.tables.map(table => (
                <div key={table.table_name} className="flex items-center justify-between p-3 border rounded">
                  <div className="flex items-center space-x-3">
                    <Badge variant="outline" className="font-mono">{table.table_name}</Badge>
                    <div className="text-sm text-gray-600">
                      {table.column_count} columns
                    </div>
                  </div>
                  <div className="flex space-x-2">
                    <Badge variant={table.has_id ? "default" : "destructive"}>
                      ID: {table.has_id ? 'OK' : 'Missing'}
                    </Badge>
                    <Badge variant={table.has_timestamps ? "default" : "secondary"}>
                      Timestamps: {table.has_timestamps ? 'OK' : 'Missing'}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {status.missing_tables.length > 0 && (
        <div className="bg-yellow-50 border border-yellow-200 rounded p-4">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="h-4 w-4 text-yellow-600" />
            <span className="font-semibold text-yellow-600">Missing Tables</span>
          </div>
          <p className="mt-1 text-yellow-700">
            The following tables are missing from your database: {status.missing_tables.join(', ')}
            This is likely causing the sync issues you're experiencing.
          </p>
        </div>
      )}

      {!status.sync_tables_ok && (
        <Card>
          <CardHeader>
            <CardTitle>Schema Repair</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="bg-orange-50 border border-orange-200 rounded p-4">
                <div className="flex items-center space-x-2">
                  <Terminal className="h-4 w-4 text-orange-600" />
                  <span className="font-semibold text-orange-600">Warning</span>
                </div>
                <p className="mt-1 text-orange-700">
                  This will drop all existing data and recreate the database schema.
                  Only use this if you're experiencing sync issues and have backed up your data.
                </p>
              </div>
              
              <div className="flex space-x-2">
                <Button 
                  onClick={repairSchema} 
                  variant="destructive"
                  className="flex items-center space-x-2"
                >
                  <DatabaseBackup className="h-4 w-4" />
                  <span>Repair Schema</span>
                </Button>
                
                {repairStatus && (
                  <div className="flex items-center space-x-2 p-2 bg-gray-50 rounded">
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span className="text-sm">{repairStatus}</span>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}