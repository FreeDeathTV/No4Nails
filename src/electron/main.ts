import { app, BrowserWindow, Menu, ipcMain, dialog } from 'electron';
import { autoUpdater } from 'electron-updater';
import * as path from 'path';
import isDev from 'electron-is-dev';
import * as fs from 'fs';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

// Handle creating/removing shortcuts on Windows when installing/uninstalling
if (require('electron-squirrel-startup')) {
  app.quit();
}

// Global database instance
let db: any = null;

// Check if we should use cloud database for development
const shouldUseCloudDatabaseForDevelopment = () => {
  return process.env.NEXT_PUBLIC_USE_CLOUD_DB === 'true';
};

/**
 * Initialize the PGLite database
 */
async function initDatabase(): Promise<void> {
  try {
    console.log('[DB] Initializing PGLite database...');
    
    // Import PGLite dynamically to avoid compilation issues
    const { PGlite } = await import('@electric-sql/pglite');
    db = new PGlite();
    
    console.log('[DB] Database instance created');
    
    // Ensure UUID generation function exists
    await ensureUUIDFunction();
    
    // Initialize schema
    await initSchema();
    
    console.log('[DB] Database initialization complete');
  } catch (error) {
    console.error('[DB] Database initialization failed:', error);
    throw error;
  }
}

/**
 * Ensure UUID generation function exists in the database
 */
async function ensureUUIDFunction(): Promise<void> {
  try {
    console.log('[DB] Checking for UUID generation function...');
    
    // Check if gen_random_uuid function exists
    const result = await db.query(`
      SELECT proname FROM pg_proc WHERE proname = 'gen_random_uuid'
    `);
    
    if (result.rows.length > 0) {
      console.log('[DB] gen_random_uuid function already exists');
      return;
    }
    
    console.log('[DB] gen_random_uuid function not found, creating it...');
    
    // Try to create the function
    try {
      await db.exec(`
        CREATE OR REPLACE FUNCTION gen_random_uuid()
        RETURNS uuid
        LANGUAGE sql
        AS $$
          SELECT gen_random_bytes(16)::uuid
        $$;
      `);
      console.log('[DB] gen_random_uuid function created');
    } catch (error) {
      console.log('[DB] Could not create gen_random_uuid function:', error);
      
      // Try alternative approach - use uuid_generate_v4 if available
      try {
        const uuidGenerateV4Check = await db.query(`
          SELECT proname FROM pg_proc WHERE proname = 'uuid_generate_v4'
        `);
        
        if (uuidGenerateV4Check.rows.length > 0) {
          console.log('[DB] Using uuid_generate_v4 as fallback');
          
          // Create gen_random_uuid as an alias
          await db.exec(`
            CREATE OR REPLACE FUNCTION gen_random_uuid()
            RETURNS uuid
            LANGUAGE sql
            AS $$
              SELECT uuid_generate_v4()
            $$;
          `);
          console.log('[DB] gen_random_uuid function created as uuid_generate_v4 alias');
        } else {
          console.log('[DB] Neither gen_random_uuid nor uuid_generate_v4 available');
          
          // Create a simple UUID generator using random bytes
          await db.exec(`
            CREATE OR REPLACE FUNCTION gen_random_uuid()
            RETURNS uuid
            LANGUAGE sql
            AS $$
              SELECT 
                (lpad(to_hex((random() * 4294967296)::bigint), 8, '0') ||
                 lpad(to_hex((random() * 65536)::bigint), 4, '0') ||
                 lpad(to_hex(((random() * 4096)::bigint | 16384)), 4, '0') ||
                 lpad(to_hex(((random() * 16384)::bigint | 32768)), 4, '0') ||
                 lpad(to_hex((random() * 4294967296)::bigint), 8, '0') ||
                 lpad(to_hex((random() * 65536)::bigint), 4, '0'))::uuid
            $$;
          `);
          console.log('[DB] gen_random_uuid function created with custom implementation');
        }
      } catch (error2) {
        console.error('[DB] Could not create any UUID generation function:', error2);
        throw error2;
      }
    }
  } catch (error) {
    console.error('[DB] Error ensuring UUID function:', error);
    throw error;
  }
}

/**
 * Initialize database schema
 */
async function initSchema(): Promise<void> {
  if (!db) {
    throw new Error('Database not initialized');
  }

  try {
    console.log('[DB] Initializing schema...');
    
    // Create enums first (handle duplicates gracefully)
    try {
      await db.exec(`
        CREATE TYPE booking_status AS ENUM ('draft', 'deposit_paid', 'confirmed', 'rejected', 'cancelled');
        CREATE TYPE appointment_treatment_status AS ENUM ('scheduled', 'in_progress', 'completed', 'cancelled');
        CREATE TYPE colour_type AS ENUM ('gel', 'builder', 'polish', 'other');
        CREATE TYPE used_as AS ENUM ('main', 'accent', 'builder');
      `);
      console.log('[DB] Enums created successfully');
    } catch (enumError: any) {
      // Check if it's a duplicate object error (enum already exists)
      if (enumError?.code === '42710') {
        console.log('[DB] Enums already exist, skipping creation');
      } else {
        throw enumError;
      }
    }
    
    // Create tables and other schema objects with UUID support
    await db.exec(`
      -- Clients table
      CREATE TABLE IF NOT EXISTS clients (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name TEXT NOT NULL,
        initials TEXT NOT NULL,
        phone TEXT,
        notes TEXT,
        visit_count INTEGER DEFAULT 0,
        preferred_rebooking_interval_weeks INTEGER,
        portal_enabled BOOLEAN DEFAULT false,
        login_passcode_hash TEXT,
        login_token TEXT,
        last_login_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
      );

      -- Treatments table
      CREATE TABLE IF NOT EXISTS treatments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name TEXT NOT NULL,
        shorthand TEXT NOT NULL,
        category TEXT NOT NULL,
        service_duration_minutes INTEGER NOT NULL,
        price_default NUMERIC NOT NULL,
        default_rebooking_interval_weeks INTEGER,
        colour_ids TEXT[],
        is_active BOOLEAN DEFAULT true NOT NULL,
        created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
        code TEXT NOT NULL,
        CONSTRAINT treatments_code_unique UNIQUE (code)
      );

      -- Appointments table
      CREATE TABLE IF NOT EXISTS appointments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        client_id UUID REFERENCES clients(id),
        treatment_id UUID REFERENCES treatments(id),
        start_time TIMESTAMPTZ,
        booking_status booking_status DEFAULT 'draft' NOT NULL,
        buffer_duration_minutes INTEGER DEFAULT 15 NOT NULL,
        is_personal BOOLEAN DEFAULT false NOT NULL,
        is_all_day BOOLEAN DEFAULT false NOT NULL,
        personal_title TEXT,
        notes TEXT,
        stripe_payment_intent_id TEXT,
        medical_notes_acknowledged_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
      );

      -- Appointment treatments join table
      CREATE TABLE IF NOT EXISTS appointment_treatments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        appointment_id UUID NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
        treatment_id UUID REFERENCES treatments(id),
        name TEXT NOT NULL,
        price NUMERIC NOT NULL,
        duration_minutes INTEGER NOT NULL,
        status appointment_treatment_status DEFAULT 'scheduled' NOT NULL,
        added_at TIMESTAMPTZ DEFAULT now() NOT NULL
      );

      -- Appointment notes
      CREATE TABLE IF NOT EXISTS appointment_notes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        appointment_id UUID NOT NULL REFERENCES appointments(id),
        tag TEXT NOT NULL,
        note TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT now() NOT NULL
      );

      -- Client notes
      CREATE TABLE IF NOT EXISTS client_notes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        client_id UUID REFERENCES clients(id) NOT NULL,
        appointment_id UUID REFERENCES appointments(id),
        tag TEXT NOT NULL,
        note TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
      );

      -- Colours table
      CREATE TABLE IF NOT EXISTS colours (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        brand TEXT NOT NULL,
        code TEXT NOT NULL,
        name TEXT,
        type colour_type DEFAULT 'gel' NOT NULL,
        hex_value TEXT,
        created_at TIMESTAMPTZ DEFAULT now() NOT NULL
      );

      -- Appointment colours
      CREATE TABLE IF NOT EXISTS appointment_colours (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        appointment_id UUID REFERENCES appointments(id),
        colour_id UUID REFERENCES colours(id),
        used_as used_as DEFAULT 'main' NOT NULL,
        created_at TIMESTAMPTZ DEFAULT now() NOT NULL
      );

      -- Settings table
      CREATE TABLE IF NOT EXISTS settings (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        opening_time TEXT NOT NULL,
        closing_time TEXT NOT NULL,
        working_days TEXT[] NOT NULL,
        default_buffer INTEGER NOT NULL,
        note_tags TEXT[],
        created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
      );

      -- DB version table
      CREATE TABLE IF NOT EXISTS db_version (
        version INTEGER NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
      );

      -- Sync state table
      CREATE TABLE IF NOT EXISTS sync_state (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        local_timestamp BIGINT,
        cloud_timestamp BIGINT
      );

      -- Sync log table
      CREATE TABLE IF NOT EXISTS sync_log (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        operation TEXT NOT NULL CHECK (operation IN ('insert', 'update', 'delete')),
        table_name TEXT NOT NULL,
        record_id UUID NOT NULL,
        old_values JSONB,
        new_values JSONB,
        created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
        synced_at TIMESTAMPTZ,
        sync_batch_id UUID,
        checksum TEXT,
        CONSTRAINT sync_log_at_least_one_values CHECK (
          (operation = 'insert' AND old_values IS NULL) OR
          (operation = 'update' AND old_values IS NOT NULL AND new_values IS NOT NULL) OR
          (operation = 'delete' AND new_values IS NULL)
        )
      );

      -- Sync audit table (with proper ID generation)
      CREATE TABLE IF NOT EXISTS sync_audit (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        operation TEXT NOT NULL CHECK (operation IN ('upload', 'download', 'conflict', 'validation_error')),
        status TEXT NOT NULL CHECK (status IN ('success', 'failed', 'partial')),
        records_affected INTEGER,
        error_message TEXT,
        started_at TIMESTAMPTZ DEFAULT now() NOT NULL,
        completed_at TIMESTAMPTZ,
        duration_ms INTEGER,
        batch_id UUID
      );

      -- Sync log cloud table
      CREATE TABLE IF NOT EXISTS sync_log_cloud (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        operation TEXT NOT NULL CHECK (operation IN ('insert', 'update', 'delete')),
        table_name TEXT NOT NULL,
        record_id UUID NOT NULL,
        old_values JSONB,
        new_values JSONB,
        created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
        checksum TEXT
      );

      -- Indexes for performance
      CREATE INDEX IF NOT EXISTS idx_sync_log_created_at ON sync_log (created_at);
      CREATE INDEX IF NOT EXISTS idx_sync_log_synced_at ON sync_log (synced_at);
      CREATE INDEX IF NOT EXISTS idx_sync_log_table_name ON sync_log (table_name);
      CREATE INDEX IF NOT EXISTS idx_sync_log_record_id ON sync_log (record_id);
      CREATE INDEX IF NOT EXISTS idx_sync_log_batch_id ON sync_log (sync_batch_id);
      
      CREATE INDEX IF NOT EXISTS idx_sync_audit_operation_status ON sync_audit (operation, status);
      CREATE INDEX IF NOT EXISTS idx_sync_audit_batch_id ON sync_audit (batch_id);
      CREATE INDEX IF NOT EXISTS idx_sync_audit_started_at ON sync_audit (started_at);
      
      CREATE INDEX IF NOT EXISTS idx_sync_log_cloud_created_at ON sync_log_cloud (created_at);
      CREATE INDEX IF NOT EXISTS idx_sync_log_cloud_table_name ON sync_log_cloud (table_name);
      CREATE INDEX IF NOT EXISTS idx_sync_log_cloud_record_id ON sync_log_cloud (record_id);

      -- Insert initial data (only if not exists)
      INSERT INTO db_version (version) VALUES (1) ON CONFLICT DO NOTHING;
      INSERT INTO settings (id, opening_time, closing_time, working_days, default_buffer, note_tags) 
      VALUES (gen_random_uuid(), '09:00', '17:00', ARRAY['monday', 'tuesday', 'wednesday', 'thursday', 'friday'], 15, ARRAY['Allergy', 'Medical', 'Other'])
      ON CONFLICT DO NOTHING;
    `);
    
    console.log('[DB] Schema initialized successfully');
  } catch (error) {
    console.error('[DB] Schema initialization failed:', error);
    throw error;
  }
}

/**
 * Register IPC handlers for database operations
 */
function registerDatabaseHandlers(): void {
  // Query handler
  ipcMain.handle('db:query', async (event, sql: string) => {
    try {
      if (!db) {
        throw new Error('Database not initialized');
      }
      
      console.log('[DB] Executing query:', sql.substring(0, 100) + '...');
      const result = await db.query(sql);
      console.log('[DB] Query completed successfully');
      return result;
    } catch (error) {
      console.error('[DB] Query failed:', error);
      throw error;
    }
  });

  // Exec handler
  ipcMain.handle('db:exec', async (event, sql: string) => {
    try {
      if (!db) {
        throw new Error('Database not initialized');
      }
      
      console.log('[DB] Executing statement:', sql.substring(0, 100) + '...');
      await db.exec(sql);
      console.log('[DB] Statement executed successfully');
    } catch (error) {
      console.error('[DB] Statement execution failed:', error);
      throw error;
    }
  });

  // Init schema handler
  ipcMain.handle('db:init-schema', async () => {
    try {
      console.log('[DB] Initializing schema via IPC...');
      await initSchema();
      console.log('[DB] Schema initialization via IPC completed');
    } catch (error) {
      console.error('[DB] Schema initialization via IPC failed:', error);
      throw error;
    }
  });
}

let mainWindow: BrowserWindow | null = null;

/**
 * Wait for the Next.js server to be ready
 */
async function waitForServer(url: string, maxAttempts: number = 60, delay: number = 1000): Promise<boolean> {
  console.log(`[ELECTRON] Waiting for server at ${url}...`);
  
  for (let i = 0; i < maxAttempts; i++) {
    try {
      // Use a simple fetch-like approach with Node.js http module
      const { stdout } = await execAsync(`node -e "const http = require('http'); http.get('${url}', (res) => { process.exit(res.statusCode === 200 ? 0 : 1); }).on('error', () => process.exit(1)); setTimeout(() => process.exit(1), 5000);"`);
      console.log(`[ELECTRON] Server check attempt ${i + 1}: Server responded`);
      return true;
    } catch (error) {
      // Server not ready yet, continue waiting
      if (i % 10 === 0) { // Log every 10 attempts to avoid spam
        console.log(`[ELECTRON] Server not ready yet (attempt ${i + 1}/${maxAttempts})`);
      }
    }
    
    if (i < maxAttempts - 1) {
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  
  console.error(`[ELECTRON] Server at ${url} did not become ready after ${maxAttempts * delay / 1000} seconds`);
  return false;
}

const createWindow = async () => {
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

  // In development, wait for Next.js server to be ready
  if (isDev) {
    // Try multiple ports as Next.js may use different ports
    const ports = ['3000', '3001', '3002', '3003'];
    let serverReady = false;
    let serverUrl = '';
    
    for (const port of ports) {
      const url = `http://localhost:${port}`;
      console.log(`[ELECTRON] Trying server at ${url}...`);
      const ready = await waitForServer(url, 10, 500);
      if (ready) {
        serverReady = true;
        serverUrl = url;
        break;
      }
    }
    
    if (!serverReady) {
      dialog.showErrorBox(
        'Server Error',
        'Next.js development server did not start within the expected time. Please check the terminal for any errors and try again.'
      );
      app.quit();
      return;
    }
    
    console.log(`[ELECTRON] Server ready at ${serverUrl}`);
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

  // Load the app - use localhost with flexible port detection
  const startUrl = isDev ? 'http://localhost:3000' : 'http://localhost:3000';
  mainWindow.loadURL(startUrl);

  if (isDev) {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
};

// App event handlers
app.on('ready', async () => {
  try {
    // Initialize database first
    await initDatabase();
    
    // Register IPC handlers
    registerDatabaseHandlers();
    
    // Create window
    createWindow();

    if (!isDev) {
      autoUpdater.checkForUpdatesAndNotify();
    }

    createMenu();
  } catch (error) {
    console.error('[APP] Failed to start application:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
    dialog.showErrorBox(
      'Application Error',
      `Failed to initialize database: ${errorMessage}\n\nPlease restart the application or contact support.`
    );
    app.quit();
  }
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