'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useClientStore } from '@/stores/client-store';
import { useSettingsStore } from '@/stores/settings-store';
import { clients } from '@/db/schema';
import { isElectronEnvironment } from '@/lib/environment';

/**
 * Debug component to test database operations
 * This component helps diagnose the save issue by providing direct database testing
 */
export function DebugDbTest() {
  const [clientName, setClientName] = useState('');
  const [clientInitials, setClientInitials] = useState('');
  const [testResult, setTestResult] = useState<string>('');
  const [isTesting, setIsTesting] = useState(false);

  const addClient = useClientStore((state) => state.addClient);
  const saveSettings = useSettingsStore((state) => state.saveSettings);

  const testClientSave = async () => {
    setIsTesting(true);
    setTestResult('Testing client save...');
    
    try {
      console.log('[TNR-DEBUG] Starting client save test...');
      
      const testData = {
        name: clientName || 'Test Client',
        initials: clientInitials || 'TC',
        phone: '07123456789',
        notes: 'Test client for debugging',
        preferred_rebooking_interval_weeks: 4,
      };

      console.log('[TNR-DEBUG] Calling addClient with:', testData);
      await addClient(testData);
      
      setTestResult('✅ Client save test PASSED! Check console for details.');
      console.log('[TNR-DEBUG] Client save test completed successfully');
    } catch (error) {
      setTestResult(`❌ Client save test FAILED: ${error instanceof Error ? error.message : 'Unknown error'}`);
      console.error('[TNR-DEBUG] Client save test failed:', error);
    } finally {
      setIsTesting(false);
    }
  };

  const testDirectDbSave = async () => {
    setIsTesting(true);
    setTestResult('Testing direct database save...');
    
    try {
      console.log('[TNR-DEBUG] Starting direct database test...');
      
      // Only test direct database in Electron environment
      if (!isElectronEnvironment()) {
        throw new Error('Direct database test only available in Electron environment');
      }

      // Use bridge for direct database operations
      const bridge = (window as any).dbBridge;
      if (!bridge) {
        throw new Error('Database bridge not available');
      }

      console.log('[TNR-DEBUG] Database bridge available');
      
      // Test a simple insert using raw SQL
      const testData = {
        name: clientName || 'Direct Test Client',
        initials: clientInitials || 'DTC',
        phone: '07123456789',
        notes: 'Direct database test',
        preferred_rebooking_interval_weeks: 4,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      console.log('[TNR-DEBUG] Attempting direct insert...');
      const insertSql = `
        INSERT INTO clients (name, initials, phone, notes, preferred_rebooking_interval_weeks, created_at, updated_at)
        VALUES ('${testData.name}', '${testData.initials}', '${testData.phone}', '${testData.notes}', ${testData.preferred_rebooking_interval_weeks}, '${testData.created_at}', '${testData.updated_at}')
      `;
      
      await bridge.exec(insertSql);
      console.log('[TNR-DEBUG] Direct insert completed successfully');
      
      setTestResult('✅ Direct database test PASSED! Database operations work.');
    } catch (error) {
      setTestResult(`❌ Direct database test FAILED: ${error instanceof Error ? error.message : 'Unknown error'}`);
      console.error('[TNR-DEBUG] Direct database test failed:', error);
    } finally {
      setIsTesting(false);
    }
  };

  const testSettingsSave = async () => {
    setIsTesting(true);
    setTestResult('Testing settings save...');
    
    try {
      console.log('[TNR-DEBUG] Starting settings save test...');
      
      const testSettings = {
        opening_time: '09:00',
        closing_time: '17:00',
        working_days: ['monday' as const, 'tuesday' as const, 'wednesday' as const, 'thursday' as const, 'friday' as const],
        default_buffer: 15,
        note_tags: ['general', 'medical', 'tip'],
      };

      console.log('[TNR-DEBUG] Calling saveSettings with:', testSettings);
      await saveSettings(testSettings);
      
      setTestResult('✅ Settings save test PASSED! Check console for details.');
      console.log('[TNR-DEBUG] Settings save test completed successfully');
    } catch (error) {
      setTestResult(`❌ Settings save test FAILED: ${error instanceof Error ? error.message : 'Unknown error'}`);
      console.error('[TNR-DEBUG] Settings save test failed:', error);
    } finally {
      setIsTesting(false);
    }
  };

  const clearTestResult = () => {
    setTestResult('');
  };

  return (
    <div className="fixed bottom-4 right-4 bg-white border border-neutral-200 p-4 rounded-lg shadow-lg z-50 max-w-sm">
      <h3 className="text-sm font-bold mb-2">Database Debug Test</h3>
      
      <div className="space-y-2 mb-3">
        <div>
          <Label htmlFor="clientName" className="text-xs">Client Name</Label>
          <Input
            id="clientName"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            placeholder="Test Client"
            className="text-sm"
          />
        </div>
        <div>
          <Label htmlFor="clientInitials" className="text-xs">Client Initials</Label>
          <Input
            id="clientInitials"
            value={clientInitials}
            onChange={(e) => setClientInitials(e.target.value.toUpperCase())}
            placeholder="TC"
            maxLength={3}
            className="text-sm"
          />
        </div>
      </div>

      <div className="flex gap-2 mb-3">
        <Button
          onClick={testClientSave}
          disabled={isTesting}
          className="flex-1 text-xs"
        >
          Test Client Save
        </Button>
        <Button
          onClick={testDirectDbSave}
          disabled={isTesting}
          className="flex-1 text-xs"
        >
          Test Direct DB
        </Button>
      </div>

      <div className="flex gap-2 mb-3">
        <Button
          onClick={testSettingsSave}
          disabled={isTesting}
          className="flex-1 text-xs"
        >
          Test Settings Save
        </Button>
      </div>

      <div className="flex gap-2">
        <Button
          onClick={clearTestResult}
          variant="ghost"
          className="flex-1 text-xs"
        >
          Clear Result
        </Button>
      </div>

      {testResult && (
        <div className={`mt-3 p-2 rounded text-xs ${
          testResult.includes('PASSED') ? 'bg-green-50 text-green-700 border border-green-200' :
          testResult.includes('FAILED') ? 'bg-red-50 text-red-700 border border-red-200' :
          'bg-blue-50 text-blue-700 border border-blue-200'
        }`}>
          {testResult}
        </div>
      )}

      <div className="mt-2 text-xs text-neutral-500">
        Check browser console for detailed debug logs
      </div>
    </div>
  );
}