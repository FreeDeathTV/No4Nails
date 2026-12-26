'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { clients, settings } from '@/db/schema';
import { isElectronEnvironment } from '@/lib/environment';

/**
 * Minimal database test that bypasses all mutation tracking
 * Tests the absolute basics: can we connect and insert data?
 */
export function MinimalDbTest() {
  const [testResult, setTestResult] = useState<string>('Click a test to begin...');
  const [isTesting, setIsTesting] = useState(false);

  const testDirectInsert = async () => {
    setIsTesting(true);
    setTestResult('Testing direct database insert...');
    
    try {
      console.log('[TNR-MINIMAL] Starting minimal database test...');
      
      // Only test direct database in Electron environment
      if (!isElectronEnvironment()) {
        throw new Error('Direct database test only available in Electron environment');
      }

      // Use bridge for database operations
      const bridge = (window as any).dbBridge;
      if (!bridge) {
        throw new Error('Database bridge not available');
      }

      console.log('[TNR-MINIMAL] Database bridge available, attempting insert...');
      
      // Test direct insert using raw SQL
      const testClient = {
        name: 'Minimal Test Client',
        initials: 'MTC',
        phone: '07123456789',
        notes: 'Minimal database test - no mutation tracking',
        preferred_rebooking_interval_weeks: 4,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      // Direct insert using raw SQL
      const insertSql = `
        INSERT INTO clients (name, initials, phone, notes, preferred_rebooking_interval_weeks, created_at, updated_at)
        VALUES ('${testClient.name}', '${testClient.initials}', '${testClient.phone}', '${testClient.notes}', ${testClient.preferred_rebooking_interval_weeks}, '${testClient.created_at}', '${testClient.updated_at}')
      `;
      
      await bridge.exec(insertSql);
      
      console.log('[TNR-MINIMAL] Direct insert successful!');
      setTestResult('✅ Direct database insert successful!');
      
    } catch (error) {
      console.error('[TNR-MINIMAL] Direct insert failed:', error);
      setTestResult(`❌ Direct insert failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setIsTesting(false);
    }
  };

  const testSettingsDirect = async () => {
    setIsTesting(true);
    setTestResult('Testing direct settings insert...');
    
    try {
      console.log('[TNR-MINIMAL] Starting settings test...');
      
      // Only test settings in Electron environment
      if (!isElectronEnvironment()) {
        throw new Error('Settings test only available in Electron environment');
      }

      // Use bridge for database operations
      const bridge = (window as any).dbBridge;
      if (!bridge) {
        throw new Error('Database bridge not available');
      }

      console.log('[TNR-MINIMAL] Database bridge available, attempting settings insert...');
      
      // Test settings insert using raw SQL
      const testSettings = {
        opening_time: '09:00',
        closing_time: '17:00',
        working_days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
        default_buffer: 15,
        note_tags: ['general', 'medical', 'tip'],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      // Direct insert using raw SQL
      const insertSql = `
        INSERT INTO settings (opening_time, closing_time, working_days, default_buffer, note_tags, created_at, updated_at)
        VALUES ('${testSettings.opening_time}', '${testSettings.closing_time}', '${JSON.stringify(testSettings.working_days)}', ${testSettings.default_buffer}, '${JSON.stringify(testSettings.note_tags)}', '${testSettings.created_at}', '${testSettings.updated_at}')
      `;
      
      await bridge.exec(insertSql);
      
      console.log('[TNR-MINIMAL] Settings insert successful!');
      setTestResult('✅ Settings insert successful!');
      
    } catch (error) {
      console.error('[TNR-MINIMAL] Settings insert failed:', error);
      setTestResult(`❌ Settings insert failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setIsTesting(false);
    }
  };

  const testQuery = async () => {
    setIsTesting(true);
    setTestResult('Testing database query...');
    
    try {
      console.log('[TNR-MINIMAL] Starting query test...');
      
      // Only test query in Electron environment
      if (!isElectronEnvironment()) {
        throw new Error('Query test only available in Electron environment');
      }

      // Use bridge for database operations
      const bridge = (window as any).dbBridge;
      if (!bridge) {
        throw new Error('Database bridge not available');
      }

      console.log('[TNR-MINIMAL] Database bridge available, attempting query...');
      
      // Test query using raw SQL
      const clientsResult = await bridge.query('SELECT COUNT(*) as count FROM clients');
      const settingsResult = await bridge.query('SELECT COUNT(*) as count FROM settings');
      
      console.log('[TNR-MINIMAL] Query successful!', {
        clientsCount: clientsResult.rows[0]?.count,
        settingsCount: settingsResult.rows[0]?.count
      });
      
      setTestResult(`✅ Query successful! Clients: ${clientsResult.rows[0]?.count}, Settings: ${settingsResult.rows[0]?.count}`);
      
    } catch (error) {
      console.error('[TNR-MINIMAL] Query failed:', error);
      setTestResult(`❌ Query failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <Card className="fixed top-4 left-4 bg-white border border-neutral-200 p-4 rounded-lg shadow-lg z-50 max-w-sm">
      <CardHeader>
        <CardTitle className="text-sm font-bold">Minimal DB Test</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className={`p-2 rounded text-xs ${
          testResult.includes('✅') ? 'bg-green-50 text-green-700 border border-green-200' :
          testResult.includes('❌') ? 'bg-red-50 text-red-700 border border-red-200' :
          'bg-blue-50 text-blue-700 border border-blue-200'
        }`}>
          {testResult}
        </div>
        
        <div className="flex flex-col gap-2">
          <Button
            onClick={testDirectInsert}
            disabled={isTesting}
            className="text-xs"
          >
            Test Direct Insert
          </Button>
          <Button
            onClick={testSettingsDirect}
            disabled={isTesting}
            className="text-xs"
          >
            Test Settings Insert
          </Button>
          <Button
            onClick={testQuery}
            disabled={isTesting}
            className="text-xs"
          >
            Test Query
          </Button>
        </div>
        
        <div className="text-xs text-neutral-500">
          This bypasses all mutation tracking to test core database functionality
        </div>
      </CardContent>
    </Card>
  );
}