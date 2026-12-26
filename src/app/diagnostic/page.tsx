'use client';

import { DbSchemaDiagnostic } from '@/components/db-schema-diagnostic';
import { DebugDbTest } from '@/components/debug-db-test';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useState } from 'react';
import { runDatabaseDiagnostic, repairDatabaseSchema } from '@/scripts/run-database-diagnostic';

export default function DiagnosticPage() {
  const [diagnosticResult, setDiagnosticResult] = useState<any>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [repairMessage, setRepairMessage] = useState('');

  const runDiagnostic = async () => {
    setIsRunning(true);
    setDiagnosticResult(null);
    setRepairMessage('');
    
    try {
      const result = await runDatabaseDiagnostic();
      setDiagnosticResult(result);
    } catch (error) {
      setDiagnosticResult({
        success: false,
        message: `Error: ${error instanceof Error ? error.message : 'Unknown error'}`,
        tables: [],
        missingTables: [],
        syncTablesOk: false,
        errors: []
      });
    } finally {
      setIsRunning(false);
    }
  };

  const runRepair = async () => {
    setRepairMessage('Starting repair...');
    
    try {
      const result = await repairDatabaseSchema();
      setRepairMessage(result.message);
      
      if (result.success) {
        // Re-run diagnostic after repair
        setTimeout(runDiagnostic, 1000);
      }
    } catch (error) {
      setRepairMessage(`Repair failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold">Database Diagnostic</h1>
        <div className="space-x-2">
          <Button onClick={runDiagnostic} disabled={isRunning}>
            {isRunning ? 'Running...' : 'Run Diagnostic'}
          </Button>
          <Button onClick={runRepair} variant="destructive">
            Repair Schema
          </Button>
        </div>
      </div>

      {repairMessage && (
        <Card>
          <CardHeader>
            <CardTitle>Repair Status</CardTitle>
          </CardHeader>
          <CardContent>
            <p className={repairMessage.includes('failed') ? 'text-red-600' : 'text-green-600'}>
              {repairMessage}
            </p>
          </CardContent>
        </Card>
      )}

      {diagnosticResult && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Diagnostic Results</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="flex justify-between">
                  <span className="font-semibold">Status:</span>
                  <span className={diagnosticResult.success ? 'text-green-600' : 'text-red-600'}>
                    {diagnosticResult.success ? 'HEALTHY' : 'ISSUES DETECTED'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold">Message:</span>
                  <span>{diagnosticResult.message}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold">Tables Found:</span>
                  <span>{diagnosticResult.tables.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold">Missing Tables:</span>
                  <span className={diagnosticResult.missingTables.length > 0 ? 'text-red-600' : 'text-green-600'}>
                    {diagnosticResult.missingTables.length}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold">Sync Tables OK:</span>
                  <span className={diagnosticResult.syncTablesOk ? 'text-green-600' : 'text-red-600'}>
                    {diagnosticResult.syncTablesOk ? 'YES' : 'NO'}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Missing Tables</CardTitle>
            </CardHeader>
            <CardContent>
              {diagnosticResult.missingTables.length > 0 ? (
                <div className="space-y-2">
                  {diagnosticResult.missingTables.map((table: string) => (
                    <div key={table} className="flex items-center space-x-2 p-2 bg-red-50 rounded">
                      <span className="text-red-600">❌</span>
                      <span className="font-mono">{table}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-green-600">No missing tables</div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Errors</CardTitle>
            </CardHeader>
            <CardContent>
              {diagnosticResult.errors.length > 0 ? (
                <div className="space-y-2">
                  {diagnosticResult.errors.map((error: string, index: number) => (
                    <div key={index} className="p-2 bg-red-50 rounded">
                      <span className="text-red-600">{error}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-green-600">No errors detected</div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Found Tables</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {diagnosticResult.tables.map((table: string) => (
                  <div key={table} className="flex items-center space-x-2 p-2 bg-green-50 rounded">
                    <span className="text-green-600">✅</span>
                    <span className="font-mono">{table}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Schema Diagnostic Component</CardTitle>
          </CardHeader>
          <CardContent>
            <DbSchemaDiagnostic />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Database Debug Test</CardTitle>
          </CardHeader>
          <CardContent>
            <DebugDbTest />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}