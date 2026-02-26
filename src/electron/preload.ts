// Preload script for Electron context isolation
// This runs in the renderer process but with access to Node.js APIs
// Currently empty but available for future IPC communication needs

import { ipcRenderer } from 'electron';

// Example: You can add IPC listeners here if needed in the future
// ipcRenderer.on('channel-name', (event, args) => {
//   console.log(args);
// });

export const electron = {
  // Expose safe IPC methods to the renderer
  // Example:
  // onCheckForUpdates: (callback: () => void) => ipcRenderer.on('check-for-updates', callback),
};
