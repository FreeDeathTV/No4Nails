// Preload script for Electron context isolation
// This runs in the renderer process but with access to Node.js APIs
// Exposes dbBridge for database operations

import { contextBridge, ipcRenderer } from 'electron';

  contextBridge.exposeInMainWorld('dbBridge', {
    query: (sql: string) => ipcRenderer.invoke('db:query', sql),
    exec: (sql: string) => ipcRenderer.invoke('db:exec', sql),
    initSchema: () => ipcRenderer.invoke('db:init-schema'),
  });
