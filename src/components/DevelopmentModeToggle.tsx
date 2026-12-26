'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { isElectronEnvironment, shouldUseCloudDatabaseForDevelopment } from '@/lib/environment';

/**
 * Development Mode Toggle Component
 * 
 * Allows switching between database modes during development:
 * - Cloud Database: Both localhost and electron use Supabase (unified data)
 * - Local Database: localhost uses Supabase, electron uses PGLite (separate data)
 */
export function DevelopmentModeToggle() {
  const [useCloudDb, setUseCloudDb] = useState(false);
  const [isElectron, setIsElectron] = useState(false);

  useEffect(() => {
    // Check current environment and database mode
    const checkEnvironment = () => {
      const isElectronEnv = isElectronEnvironment();
      setIsElectron(isElectronEnv);
      
      // Check if cloud database is currently being used
      const currentMode = shouldUseCloudDatabaseForDevelopment();
      setUseCloudDb(currentMode);
    };

    checkEnvironment();
  }, []);

  const toggleDatabaseMode = () => {
    const newMode = !useCloudDb;
    setUseCloudDb(newMode);
    
    // Update environment variable
    if (typeof window !== 'undefined') {
      (window as any).location.reload();
    }
  };

  // Only show in development environments
  if (process.env.NODE_ENV !== 'development') {
    return null;
  }

  return (
    <Card className="fixed bottom-4 left-4 bg-white border border-neutral-200 p-4 shadow-lg z-50 max-w-sm">
      <CardHeader>
        <CardTitle className="text-sm font-bold">Development Mode</CardTitle>
        <p className="text-xs text-neutral-600 mt-1">
          Switch database mode for development
        </p>
      </CardHeader>
      
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <Label htmlFor="cloud-db-switch" className="text-sm font-medium">
              Unified Database Mode
            </Label>
            <p className="text-xs text-neutral-600">
              {useCloudDb 
                ? "Both localhost and electron use Supabase"
                : "Separate databases (localhost: Supabase, electron: PGLite)"
              }
            </p>
          </div>
          <input
            type="checkbox"
            id="cloud-db-switch"
            checked={useCloudDb}
            onChange={() => toggleDatabaseMode()}
            className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
          />
        </div>

        <div className="text-xs text-neutral-600 space-y-1">
          <p><strong>Current Environment:</strong> {isElectron ? 'Electron' : 'Localhost'}</p>
          <p><strong>Database Mode:</strong> {useCloudDb ? 'Cloud (Supabase)' : 'Local (PGLite for electron)'}</p>
        </div>

        <div className="text-xs text-neutral-600">
          <p><strong>Tip:</strong> Enable Unified Database Mode to see the same data on both localhost and electron during development.</p>
        </div>

        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.location.reload()}
            className="text-xs"
          >
            Refresh App
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              // Open instructions in new tab
              window.open('/docs/development-mode.md', '_blank');
            }}
            className="text-xs"
          >
            Help
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}