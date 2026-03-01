import { app, BrowserWindow, Menu, ipcMain, dialog } from 'electron';
import { autoUpdater } from 'electron-updater';
import * as path from 'path';
import isDev from 'electron-is-dev';
import * as fs from 'fs';
import { PGlite } from '@electric-sql/pglite';
import * as os from 'os';

// Handle creating/removing shortcuts on Windows when installing/uninstalling
if (require('electron-squirrel-startup')) {
  app.quit();
}

let mainWindow: BrowserWindow | null = null;
let pgClient: PGlite | null = null;

async function getPgClient() {
  if (pgClient) return pgClient;

  const dbPath = path.join(app.getPath('userData'), 'nail-room.db');
  pgClient = new PGlite(`file://${dbPath}`);
  await pgClient.waitReady;
  return pgClient;
}

const createWindow = () => {
  const preloadPath = path.join(__dirname, 'preload.cjs');

  if (!isDev) {
    const nodeModulesPaths = [
      path.join(process.resourcesPath, 'app', 'node_modules'),
      path.join(process.resourcesPath, 'app.asar', 'node_modules'),
    ];
    process.env.NODE_PATH = nodeModulesPaths.join(path.delimiter);
    (require('module') as any).Module._initPaths();

    const serverEntry = path.join(process.resourcesPath, 'app', 'next', 'server.js');
    if (!fs.existsSync(serverEntry)) {
      dialog.showErrorBox(
        'Startup Error',
        `Missing Next.js server entry:\n${serverEntry}\n\nPlease reinstall or contact support.`
      );
      app.quit();
      return;
    }
    require(serverEntry);
  }

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
    icon: isDev
      ? path.join(__dirname, '../../public/icon.png')
      : path.join(process.resourcesPath, 'icon.png'),
  });

  // CSP: Fix Electron Security Warning
  // In dev: Allow unsafe-eval/inline for HMR and React DevTools
  // In prod: Restrict to self/inline (Next.js needs inline scripts)
  mainWindow.webContents.session.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          isDev
            ? "default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval'; connect-src 'self' ws: http:; style-src 'self' 'unsafe-inline';"
            : "default-src 'self' 'unsafe-inline' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline';",
        ],
      },
    });
  });

  // Load the app - dev and prod both use localhost:3000
  const startUrl = 'http://localhost:3000';
  mainWindow.loadURL(startUrl);

  if (isDev) {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
};

// App event handlers
app.on('ready', () => {
  createWindow();

  if (!isDev) {
    autoUpdater.checkForUpdatesAndNotify();
  }

  createMenu();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});

// Create application menu
const createMenu = () => {
  const template: any[] = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Exit',
          accelerator: 'CmdOrCtrl+Q',
          click: () => {
            app.quit();
          },
        },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { label: 'Undo', accelerator: 'CmdOrCtrl+Z', role: 'undo' },
        { label: 'Redo', accelerator: 'CmdOrCtrl+Y', role: 'redo' },
        { type: 'separator' },
        { label: 'Cut', accelerator: 'CmdOrCtrl+X', role: 'cut' },
        { label: 'Copy', accelerator: 'CmdOrCtrl+C', role: 'copy' },
        { label: 'Paste', accelerator: 'CmdOrCtrl+V', role: 'paste' },
      ],
    },
  ];

  if (isDev) {
    template.push({
      label: 'Development',
      submenu: [
        {
          label: 'Toggle DevTools',
          accelerator: 'CmdOrCtrl+Shift+I',
          click: () => {
            if (mainWindow) {
              mainWindow.webContents.toggleDevTools();
            }
          },
        },
        {
          label: 'Check for Updates',
          click: () => {
            if (mainWindow) {
              mainWindow.webContents.send('check-for-updates');
            }
          },
        },
      ],
    });
  }

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
};

// Auto-updater event handlers
autoUpdater.on('update-available', () => {
  if (mainWindow) {
    mainWindow.webContents.send('update-available');
    dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: 'Update Available',
      message: 'A new version of The Nail Room is available.',
      detail:
        "The app will download and install the update. You will be notified when it's ready to restart.",
    });
  }
  autoUpdater.downloadUpdate();
});

autoUpdater.on('update-downloaded', () => {
  if (mainWindow) {
    mainWindow.webContents.send('update-downloaded');
    dialog
      .showMessageBox(mainWindow, {
        type: 'info',
        title: 'Update Ready',
        message: 'Update downloaded and ready to install.',
        detail: 'The app will restart to complete the installation.',
        buttons: ['Restart Now', 'Later'],
      })
      .then((result) => {
        if (result.response === 0) {
          autoUpdater.quitAndInstall();
        }
      });
  }
});

autoUpdater.on('error', (error) => {
  if (mainWindow) {
    mainWindow.webContents.send('update-error', error.message);
  }
});

// Database IPC handlers
ipcMain.handle('db:exec', async (_event, sql: string) => {
  const client = await getPgClient();
  return client.exec(sql);
});

ipcMain.handle('db:query', async (_event, sql: string) => {
  const client = await getPgClient();
  return client.query(sql);
});

// Handle database schema initialization
ipcMain.handle('db:init-schema', async (event) => {
  try {
    const client = await getPgClient();
    
    // Create tables if they don't exist
    await client.exec(`
      CREATE TABLE IF NOT EXISTS clients (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT,
        phone TEXT,
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS client_notes (
        id TEXT PRIMARY KEY,
        client_id TEXT REFERENCES clients(id) ON DELETE CASCADE,
        content TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS treatments (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        shorthand TEXT,
        category TEXT,
        service_duration_minutes INTEGER,
        price_default DECIMAL(10,2),
        default_rebooking_interval_weeks INTEGER,
        colour_ids TEXT[],
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        code TEXT
      );

      CREATE TABLE IF NOT EXISTS colours (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        hex_code TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS appointments (
        id TEXT PRIMARY KEY,
        client_id TEXT REFERENCES clients(id) ON DELETE SET NULL,
        date DATE NOT NULL,
        start_time TIME NOT NULL,
        end_time TIME NOT NULL,
        status TEXT DEFAULT 'confirmed',
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS appointment_treatments (
        id TEXT PRIMARY KEY,
        appointment_id TEXT REFERENCES appointments(id) ON DELETE CASCADE,
        treatment_id TEXT REFERENCES treatments(id) ON DELETE SET NULL,
        colour_id TEXT REFERENCES colours(id) ON DELETE SET NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS settings (
        id TEXT PRIMARY KEY,
        opening_time TEXT DEFAULT '09:00',
        closing_time TEXT DEFAULT '17:00',
        working_days TEXT[] DEFAULT '{"monday","tuesday","wednesday","thursday","friday"}',
        default_buffer INTEGER DEFAULT 15,
        note_tags TEXT[] DEFAULT '{"general","medical","tip"}',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS sync_mutations (
        id TEXT PRIMARY KEY,
        operation TEXT NOT NULL,
        table_name TEXT NOT NULL,
        record_id TEXT NOT NULL,
        old_values JSONB,
        new_values JSONB,
        checksum TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS sync_checkpoints (
        id TEXT PRIMARY KEY,
        table_name TEXT NOT NULL,
        last_sync_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        last_sync_checksum TEXT,
        UNIQUE(table_name)
      );
    `);

    // Add missing columns to existing tables (for migration from old schema)
    try {
      await client.exec(`
        ALTER TABLE treatments ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
        ALTER TABLE treatments ADD COLUMN IF NOT EXISTS code TEXT;
        ALTER TABLE colours ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
        ALTER TABLE appointments ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
        ALTER TABLE appointments ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'confirmed';
        ALTER TABLE clients ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
        ALTER TABLE client_notes ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
        ALTER TABLE appointment_treatments ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
        ALTER TABLE settings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
      `);
    } catch (alterError) {
      console.warn('Schema migration warning (may be expected):', alterError);
    }
    
    // Insert default settings if none exist
    const settingsResult = await client.query('SELECT COUNT(*) as count FROM settings');
    const count = parseInt((settingsResult.rows[0] as any).count);
    if (count === 0) {
      await client.exec(`
        INSERT INTO settings (id, opening_time, closing_time, working_days, default_buffer, note_tags)
        VALUES ('${crypto.randomUUID()}', '09:00', '17:00', '{monday,tuesday,wednesday,thursday,friday}', 15, '{general,medical,tip}')
      `);
    }

    return { success: true, message: 'Schema initialized successfully' };
  } catch (error) {
    console.error('Database schema initialization error:', error);
    throw error;
  }
});
