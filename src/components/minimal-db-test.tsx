'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { clients, settings } from '@/db/schema';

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
      
      // Import database directly
      const { getDb } = await import('@/db');
      const db = await getDb();
      
      if (!db) {
        throw new Error('Database connection failed');
      }

      console.log('[TNR-MINIMAL] Database connected, attempting insert...');
      
      // Test direct insert without any mutation tracking
      const testClient = {
        name: 'Minimal Test Client',
        initials: 'MTC',
        phone: '07123456789',
        notes: 'Minimal database test - no mutation tracking',
        preferred_rebooking_interval_weeks: 4,
        created_at: new Date(),
        updated_at: new Date(),
      };

      // Direct insert without any mutation tracking
      await db.insert(clients).values(testClient);
      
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
      
      const { getDb } = await import('@/db');
      const db = await getDb();
      
      if (!db) {
        throw new Error('Database connection failed');
      }

      console.log('[TNR-MINIMAL] Database connected, attempting settings insert...');
      
      // Test settings insert
      const testSettings = {
        opening_time: '09:00',
        closing_time: '17:00',
        working_days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
        default_buffer: 15,
        note_tags: ['general', 'medical', 'tip'],
        created_at: new Date(),
        updated_at: new Date(),
      };

      // Direct insert without any mutation tracking
      await db.insert(settings).values(testSettings);
      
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
      
      const { getDb } = await import('@/db');
      const db = await getDb();
      
      if (!db) {
        throw new Error('Database connection failed');
      }

      console.log('[TNR-MINIMAL] Database connected, attempting query...');
      
      // Test query
      const clientsResult = await db.select().from(clients).limit(5);
      const settingsResult = await db.select().from(settings).limit(5);
      
      console.log('[TNR-MINIMAL] Query successful!', {
        clientsCount: clientsResult.length,
        settingsCount: settingsResult.length
      });
      
      setTestResult(`✅ Query successful! Clients: ${clientsResult.length}, Settings: ${settingsResult.length}`);
      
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