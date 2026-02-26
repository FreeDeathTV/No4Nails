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
  const db = await getDb();
  if (!db) throw new Error("Database not initialized");

  // Read all tables
  const [
    clientsData,
    treatmentsData,
    coloursData,
    appointmentsData,
    appointmentTreatmentsData,
    settingsData,
    dbVersionData,
    appointmentNotesData,
    clientNotesData,
    appointmentColoursData,
    syncStateData
  ] = await Promise.all([
    db.select().from(clients),
    db.select().from(treatments),
    db.select().from(colours),
    db.select().from(appointments),
    db.select().from(appointmentTreatments),
    db.select().from(settings).limit(1),
    db.select().from(dbVersion),
    db.select().from(appointmentNotes),
    db.select().from(clientNotes),
    db.select().from(appointmentColours),
    db.select().from(syncState)
  ]);

  const backup: BackupData = {
    version: BACKUP_VERSION,
    timestamp: new Date().toISOString(),
    data: {
      clients: clientsData,
      treatments: treatmentsData,
      colours: coloursData,
      appointments: appointmentsData,
      appointment_treatments: appointmentTreatmentsData,
      settings: settingsData,
      db_version: dbVersionData,
      appointment_notes: appointmentNotesData,
      client_notes: clientNotesData,
      appointment_colours: appointmentColoursData,
      sync_state: syncStateData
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

        // 3. Insert Data (using raw SQL or drizzle? Raw SQL might be faster for bulk, but drizzle is safer for types.
        // However, since we dropped tables, we need to re-init drizzle or just use raw SQL to insert.
        // We can use drizzle if we re-init it? getDb() handles init.
        // But getDb() checks if db exists.
        // Let's use raw SQL for insertion to be sure, or just loop with drizzle.
        // Using drizzle requires the db object to be valid. The db object holds the client. 
        // The client is still connected (in-memory/indexeddb).
        // So drizzle object *should* still work if the schema matches.
        
        // But we dropped tables. Drizzle might cache schema? No, Drizzle generates SQL based on definitions.
        // So it should work.
        
        // Let's use the `db` instance.
        const db = await getDb();
        if (!db) throw new Error("Database not initialized");

        // Helper to batch insert
        const insertBatch = async (table: any, rows: any[]) => {
          if (rows && rows.length > 0) {
            const effectiveRows =
              table === settings && rows.length > 1 ? [rows[0]] : rows;

            await db.insert(table).values(effectiveRows.map(row => ({
              ...row,
              created_at: row.created_at ? new Date(row.created_at) : undefined,
              updated_at: row.updated_at ? new Date(row.updated_at) : undefined,
              start_time: row.start_time ? new Date(row.start_time) : undefined,
              end_time: row.end_time ? new Date(row.end_time) : undefined,
              last_login_at: row.last_login_at ? new Date(row.last_login_at) : undefined,
              added_at: row.added_at ? new Date(row.added_at) : undefined,
              medical_notes_acknowledged_at: row.medical_notes_acknowledged_at ? new Date(row.medical_notes_acknowledged_at) : undefined,
            })));
          }
        };

        // Insert in dependency order
        await insertBatch(clients, backup.data.clients);
        await insertBatch(treatments, backup.data.treatments);
        await insertBatch(colours, backup.data.colours);
        await insertBatch(settings, backup.data.settings);
        await insertBatch(dbVersion, backup.data.db_version);
        
        await insertBatch(appointments, backup.data.appointments);
        
        await insertBatch(appointmentTreatments, backup.data.appointment_treatments);
        if (backup.data.appointment_notes) await insertBatch(appointmentNotes, backup.data.appointment_notes);
        if (backup.data.client_notes) await insertBatch(clientNotes, backup.data.client_notes);
        if (backup.data.appointment_colours) await insertBatch(appointmentColours, backup.data.appointment_colours);
        if (backup.data.sync_state) await insertBatch(syncState, backup.data.sync_state);
        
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
