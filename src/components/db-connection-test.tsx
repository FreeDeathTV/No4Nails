'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { sql } from 'drizzle-orm';
import { isElectronEnvironment } from '@/lib/environment';

/**
 * Database connection test component
 * Tests if the database is properly initialized and accessible
 */
export function DbConnectionTest() {
  const [dbStatus, setDbStatus] = useState<string>('Checking database...');
  const [isTesting, setIsTesting] = useState(false);

  const testDbConnection = async () => {
    setIsTesting(true);
    setDbStatus('Testing database connection...');
    
    try {
      console.log('[TNR-DEBUG] Starting database connection test...');
      
      // Only test database connection in Electron environment
      if (!isElectronEnvironment()) {
        throw new Error('Database connection test only available in Electron environment');
      }

      // Check if dbBridge is available
      const bridge = (window as any).dbBridge;
      if (!bridge) {
        throw new Error('Database bridge not available');
      }
      
      console.log('[TNR-DEBUG] Database bridge available, testing connection...');
      
      // Test a simple query using the bridge
      console.log('[TNR-DEBUG] Testing simple query...');
      const result = await bridge.query('SELECT 1 as test');
      console.log('[TNR-DEBUG] Bridge query result:', result);
      
      setDbStatus('✅ Database connection and queries working');
      
    } catch (error) {
      console.error('[TNR-DEBUG] Database connection test failed:', error);
      setDbStatus(`❌ Database connection failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setIsTesting(false);
    }
  };

  const testSchemaTables = async () => {
    setIsTesting(true);
    setDbStatus('Testing schema tables...');
    
    try {
      console.log('[TNR-DEBUG] Starting schema tables test...');
      
      // Only test schema tables in Electron environment
      if (!isElectronEnvironment()) {
        throw new Error('Schema tables test only available in Electron environment');
      }

      // Use bridge for schema test
      const bridge = (window as any).dbBridge;
      if (!bridge) {
        throw new Error('Database bridge not available');
      }
      
      // Test if sync tables exist
      const syncTables = ['sync_log', 'sync_audit', 'sync_state', 'sync_log_cloud'];
      const results: { [key: string]: boolean } = {};
      
      for (const table of syncTables) {
        try {
          // Use the raw SQL method for checking table existence
          const result = await bridge.query(`SELECT to_regclass('public.${table}') as exists`);
          const exists = result.rows[0]?.exists;
          results[table] = Boolean(exists);
          console.log(`[TNR-DEBUG] Table ${table} exists:`, results[table]);
        } catch (error) {
          console.warn(`[TNR-DEBUG] Failed to check table ${table}:`, error);
          results[table] = false;
        }
      }
      
      const allTablesExist = Object.values(results).every(exist => exist);
      setDbStatus(allTablesExist 
        ? '✅ All sync tables exist'
        : `❌ Some sync tables missing: ${JSON.stringify(results)}`
      );
      
    } catch (error) {
      console.error('[TNR-DEBUG] Schema tables test failed:', error);
      setDbStatus(`❌ Schema tables test failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setIsTesting(false);
    }
  };

  useEffect(() => {
    // Auto-run connection test on mount
    testDbConnection();
  }, []);

  return (
    <Card className="fixed top-4 right-4 bg-white border border-neutral-200 p-4 rounded-lg shadow-lg z-50 max-w-sm">
      <CardHeader>
        <CardTitle className="text-sm font-bold">Database Status</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className={`p-2 rounded text-xs ${
          dbStatus.includes('✅') ? 'bg-green-50 text-green-700 border border-green-200' :
          dbStatus.includes('❌') ? 'bg-red-50 text-red-700 border border-red-200' :
          'bg-blue-50 text-blue-700 border border-blue-200'
        }`}>
          {dbStatus}
        </div>
        
        <div className="flex gap-2">
          <Button
            onClick={testDbConnection}
            disabled={isTesting}
            className="flex-1 text-xs"
          >
            Test Connection
          </Button>
          <Button
            onClick={testSchemaTables}
            disabled={isTesting}
            className="flex-1 text-xs"
          >
            Test Schema
          </Button>
        </div>
        
        <div className="text-xs text-neutral-500">
          This test checks if the database is properly initialized and accessible
        </div>
      </CardContent>
    </Card>
  );
}