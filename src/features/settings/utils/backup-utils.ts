import { getDb } from '@/db';
import { 
  clients, 
  treatments, 
  colours, 
  appointments, 
  appointmentTreatments, 
  settings, 
  dbVersion,
  appointmentNotes,
  clientNotes,
  appointmentColours,
  syncState
} from '@/db/schema';
import { SCHEMA_SQL } from '@/db/schema-sql';
import { triggerPostWriteSync } from '@/features/settings/utils/auto-sync';

// Define the shape of the backup JSON
export interface BackupData {
  version: number;
  timestamp: string;
  data: {
    clients: any[];
    treatments: any[];
    colours: any[];
    appointments: any[];
    appointment_treatments: any[];
    settings: any[];
    db_version: any[];
    appointment_notes?: any[];
    client_notes?: any[];
    appointment_colours?: any[];
    sync_state?: any[];
  };
}

const BACKUP_VERSION = 1;

/**
 * Exports all database tables to a JSON file.
 */
export async function exportData() {
  // Use bridge for database operations
  const bridge = (window as any).dbBridge;
  if (!bridge) throw new Error("Database bridge not available");

  try {
    // Read all tables using raw SQL
    const [
      clientsResult,
      treatmentsResult,
      coloursResult,
      appointmentsResult,
      appointmentTreatmentsResult,
      settingsResult,
      dbVersionResult,
      appointmentNotesResult,
      clientNotesResult,
      appointmentColoursResult,
      syncStateResult
    ] = await Promise.all([
      bridge.query('SELECT * FROM clients'),
      bridge.query('SELECT * FROM treatments'),
      bridge.query('SELECT * FROM colours'),
      bridge.query('SELECT * FROM appointments'),
      bridge.query('SELECT * FROM appointment_treatments'),
      bridge.query('SELECT * FROM settings LIMIT 1'),
      bridge.query('SELECT * FROM db_version'),
      bridge.query('SELECT * FROM appointment_notes'),
      bridge.query('SELECT * FROM client_notes'),
      bridge.query('SELECT * FROM appointment_colours'),
      bridge.query('SELECT * FROM sync_state')
    ]);

    const backup: BackupData = {
      version: BACKUP_VERSION,
      timestamp: new Date().toISOString(),
      data: {
        clients: clientsResult.rows,
        treatments: treatmentsResult.rows,
        colours: coloursResult.rows,
        appointments: appointmentsResult.rows,
        appointment_treatments: appointmentTreatmentsResult.rows,
        settings: settingsResult.rows,
        db_version: dbVersionResult.rows,
        appointment_notes: appointmentNotesResult.rows,
        client_notes: clientNotesResult.rows,
        appointment_colours: appointmentColoursResult.rows,
        sync_state: syncStateResult.rows
      }
    };

    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `no4-backup-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch (error) {
    throw new Error(`Export failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Imports data from a JSON file, wiping the existing database.
 */
export async function importData(file: File) {
  return new Promise<void>((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = async (e) => {
      try {
        const json = e.target?.result as string;
        const backup = JSON.parse(json) as BackupData;

        // Basic validation
        if (!backup.data || !Array.isArray(backup.data.clients)) {
          throw new Error("Invalid backup file format");
        }

        const client = (window as any).__pglite_client;
        if (!client) throw new Error("PGlite client not found");

        // 1. Wipe DB
        await client.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');

        // 2. Recreate Schema
        await client.exec(SCHEMA_SQL);

        // 3. Insert Data using raw SQL for better performance and reliability
        const insertBatch = async (tableName: string, rows: any[]) => {
          if (rows && rows.length > 0) {
            // Handle settings table which should only have one row
            const effectiveRows = tableName === 'settings' && rows.length > 1 ? [rows[0]] : rows;

            for (const row of effectiveRows) {
              // Convert dates to ISO strings for SQL
              const rowWithDates = {
                ...row,
                created_at: row.created_at ? new Date(row.created_at).toISOString() : undefined,
                updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
                start_time: row.start_time ? new Date(row.start_time).toISOString() : undefined,
                end_time: row.end_time ? new Date(row.end_time).toISOString() : undefined,
                last_login_at: row.last_login_at ? new Date(row.last_login_at).toISOString() : undefined,
                added_at: row.added_at ? new Date(row.added_at).toISOString() : undefined,
                medical_notes_acknowledged_at: row.medical_notes_acknowledged_at ? new Date(row.medical_notes_acknowledged_at).toISOString() : undefined,
              };

              // Build INSERT statement
              const columns = Object.keys(rowWithDates).join(', ');
              const values = Object.values(rowWithDates)
                .map(value => {
                  if (value === null || value === undefined) return 'NULL';
                  if (typeof value === 'string') return `'${value.replace(/'/g, "''")}'`;
                  if (typeof value === 'number') return value;
                  if (typeof value === 'boolean') return value ? 'true' : 'false';
                  return `'${JSON.stringify(value)}'`;
                })
                .join(', ');

              await client.exec(`INSERT INTO ${tableName} (${columns}) VALUES (${values})`);
            }
          }
        };

        // Insert in dependency order
        await insertBatch('clients', backup.data.clients);
        await insertBatch('treatments', backup.data.treatments);
        await insertBatch('colours', backup.data.colours);
        await insertBatch('settings', backup.data.settings);
        await insertBatch('db_version', backup.data.db_version);
        
        await insertBatch('appointments', backup.data.appointments);
        
        await insertBatch('appointment_treatments', backup.data.appointment_treatments);
        if (backup.data.appointment_notes) await insertBatch('appointment_notes', backup.data.appointment_notes);
        if (backup.data.client_notes) await insertBatch('client_notes', backup.data.client_notes);
        if (backup.data.appointment_colours) await insertBatch('appointment_colours', backup.data.appointment_colours);
        if (backup.data.sync_state) await insertBatch('sync_state', backup.data.sync_state);
        
        // Update local timestamp to ensure auto-sync detects the change
        triggerPostWriteSync();

        // Reload page to refresh stores
        window.location.reload();
        
        resolve();
      } catch (err) {
        reject(err);
      }
    };
    
    reader.onerror = (err) => reject(err);
    reader.readAsText(file);
  });
}
