import { getDb } from '@/db';
import { supabase } from '@/lib/supabase/client';
import { useSettingsStore } from '@/stores/settings-store';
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
  appointmentColours
} from '@/db/schema';
import { SCHEMA_SQL } from '@/db/schema-sql';
import { LOCAL_SYNC_KEY, recordMutation, generateChecksum, markMutationsAsSynced } from './sync-helpers';

async function ensureSupabaseTreatmentsCodeColumn() {
  const { error } = await supabase.from('treatments').select('code').limit(1);
  if (error) {
    console.error('[TNR-ERROR] ADR-08 violation: Supabase treatments.code column missing or inaccessible.', error);
    throw new Error('ADR-08 violation: Supabase schema is not aligned (treatments.code missing). Apply Supabase migration v2.3 before syncing.');
  }
}

async function ensureSupabaseSettingsSingleton(localSettings: any[]) {
  if (!localSettings || localSettings.length === 0) return;

  const local = localSettings[0] as any;
  const localId = local.id as string | undefined;
  if (!localId) {
    console.warn('[TNR-WARN] Local settings row missing id; skipping Supabase singleton enforcement.');
    return;
  }

  const { data, error } = await supabase.from('settings').select('id');
  if (error) {
    console.error('[TNR-ERROR] Failed to read Supabase settings for singleton enforcement:', error);
    throw new Error('Failed to read Supabase settings for singleton enforcement');
  }

  const extraIds =
    (data || [])
      .map((row: any) => row.id as string | null)
      .filter((id) => id && id !== localId);

  if (!extraIds.length) return;

  const { error: deleteError } = await supabase
    .from('settings')
    .delete()
    .in('id', extraIds);

  if (deleteError) {
    console.error('[TNR-ERROR] Failed to delete extra settings rows on Supabase:', deleteError);
    throw new Error('Failed to enforce settings singleton on Supabase');
  }
}

/**
 * Helper function to upload data to a specific table
 */
async function uploadTable(tableName: string, data: any[], idColumn: string = 'id') {
  if (!data || data.length === 0) return;
  
  const { error } = await supabase
    .from(tableName)
    .upsert(data, {
      onConflict: idColumn,
      ignoreDuplicates: false
    });
    
  if (error) {
    console.error(`[TNR-ERROR] Failed to upload to ${tableName}:`, error);
    throw new Error(`Failed to upload to ${tableName}: ${error.message}`);
  }
}

/**
 * Uploads all local PGlite data to Supabase.
 * Uses upsert to overwrite existing records.
 */
export async function uploadToCloud() {
  console.log('[TNR-INFO] Starting cloud upload process...');

  // 0. Readiness Check
  const isHydrated = useSettingsStore.getState().isHydrated;
  if (!isHydrated) {
    console.error('[TNR-ERROR] Upload aborted: Settings Store not hydrated.');
    return false;
  }

  const db = await getDb();
  if (!db) {
    console.error('[TNR-ERROR] Upload aborted: Database not initialized');
    return false;
  }

  try {
    await ensureSupabaseTreatmentsCodeColumn();
    
    // 1. Get unsynced mutations for batch processing
    const { getUnsyncedMutations } = await import('./sync-helpers');
    const unsyncedMutations = await getUnsyncedMutations();
    
    if (unsyncedMutations.length === 0) {
      console.log('[TNR-INFO] No unsynced mutations found. Skipping upload.');
      return true;
    }

    console.log(`[TNR-INFO] Found ${unsyncedMutations.length} unsynced mutations for upload.`);
    
    // 2. Create sync batch
    const batchId = crypto.randomUUID();
    const batchStartTime = new Date();
    
    // 3. Process mutations by table in dependency order
    const tables = [
      'clients', 'treatments', 'colours', 'settings', 'db_version',
      'appointments', 'appointment_treatments', 'appointment_notes', 
      'client_notes', 'appointment_colours'
    ];
    
    let recordsUploaded = 0;
    
    for (const tableName of tables) {
      const tableMutations = unsyncedMutations.filter(m => m.table_name === tableName);
      if (tableMutations.length === 0) continue;
      
      console.log(`[TNR-INFO] Processing ${tableMutations.length} mutations for ${tableName}...`);
      
      // Group mutations by operation
      const inserts = tableMutations.filter(m => m.operation === 'insert');
      const updates = tableMutations.filter(m => m.operation === 'update');
      const deletes = tableMutations.filter(m => m.operation === 'delete');
      
      // Handle inserts
      if (inserts.length > 0) {
        const data = inserts.map(m => m.new_values);
        await uploadTable(tableName, data, 'id');
        recordsUploaded += inserts.length;
      }
      
      // Handle updates
      if (updates.length > 0) {
        const data = updates.map(m => {
          const newValues = m.new_values as any;
          return { id: m.record_id, ...newValues };
        });
        await uploadTable(tableName, data, 'id');
        recordsUploaded += updates.length;
      }
      
      // Handle deletes (soft delete by setting deleted_at)
      if (deletes.length > 0) {
        for (const mutation of deletes) {
          await supabase
            .from(tableName)
            .update({ deleted_at: new Date().toISOString() })
            .eq('id', mutation.record_id);
        }
        recordsUploaded += deletes.length;
      }
    }
    
    // 4. Mark mutations as synced
    await markMutationsAsSynced(batchId, new Date());
    
    console.log(`[TNR-INFO] Batch upload completed. ${recordsUploaded} records processed.`);
    
    // 5. Update Timestamps (Only runs if above succeeded)
    await updateSyncTimestamps();

    return true;
  } catch (error) {
    console.error('[TNR-ERROR] Upload failed:', error);
    return false;
  }
}

/**
 * Downloads all data from Supabase and replaces the local PGlite database.
 */
export async function downloadFromCloud(targetTimestamp?: string) {
  const fetchTable = async (tableName: string, singleton?: boolean) => {
    const query = singleton
      ? supabase.from(tableName).select('*').limit(1)
      : supabase.from(tableName).select('*');
    const { data, error } = await query;
    if (error) {
      console.error(`Error fetching ${tableName}:`, error);
      throw new Error(`Failed to fetch ${tableName}: ${error.message}`);
    }
    return data || [];
  };

  const [
    clientsData,
    treatmentsData,
    coloursData,
    settingsData,
    dbVersionData,
    appointmentsData,
    appointmentTreatmentsData,
    appointmentNotesData,
    clientNotesData,
    appointmentColoursData
  ] = await Promise.all([
    fetchTable('clients'),
    fetchTable('treatments'),
    fetchTable('colours'),
    fetchTable('settings', true),
    fetchTable('db_version'),
    fetchTable('appointments'),
    fetchTable('appointment_treatments'),
    fetchTable('appointment_notes'),
    fetchTable('client_notes'),
    fetchTable('appointment_colours')
  ]);

  // 2. Wipe and Re-init Local DB
  const client = (window as any).__pglite_client;
  if (!client) throw new Error('PGlite client not found');

  await client.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await client.exec(SCHEMA_SQL);

  const db = await getDb();
  if (!db) throw new Error('Database not initialized');

  // 3. Insert Data (Helper)

  /**
   * Normalise appointment-level booking_status values.
   * Valid values: draft | deposit_paid | confirmed | rejected | cancelled
   */
  const normalizeBookingStatus = (value: any): string => {
    if (!value) return 'draft';
    const v = String(value).trim().toLowerCase();
    if (['draft', 'deposit_paid', 'confirmed', 'rejected', 'cancelled'].includes(v)) return v;
    if (v === 'pending') return 'draft';
    // Legacy appointment_treatment_status values that leaked into booking_status
    if (v === 'scheduled' || v === 'in_progress') return 'confirmed';
    if (v === 'completed') return 'confirmed';
    return 'draft';
  };

  /**
   * Normalise appointment_treatments.status values.
   * Valid values: scheduled | in_progress | completed | cancelled
   * (appointmentTreatmentStatusEnum — NOT bookingStatusEnum)
   */
  const normalizeTreatmentStatus = (value: any): string => {
    if (!value) return 'scheduled';
    const v = String(value).trim().toLowerCase();
    if (['scheduled', 'in_progress', 'completed', 'cancelled'].includes(v)) return v;
    // Legacy booking_status values that were incorrectly stored here
    if (v === 'confirmed' || v === 'draft' || v === 'deposit_paid') return 'scheduled';
    if (v === 'rejected') return 'cancelled';
    if (v === 'pending') return 'scheduled';
    return 'scheduled';
  };

  const insertBatch = async (table: any, rows: any[]) => {
    if (rows && rows.length > 0) {
      const effectiveRows =
        table === settings && rows.length > 1 ? [rows[0]] : rows;

      await db.insert(table).values(
        effectiveRows.map(row => {
          const normalized: any = { ...row };

          if (table === appointments) {
            const raw = (row as any).booking_status ?? (row as any).status;
            normalized.booking_status = normalizeBookingStatus(raw);
          }

          if (table === appointmentTreatments) {
            const raw = (row as any).status;
            normalized.status = normalizeTreatmentStatus(raw);
          }

          return {
            ...normalized,
            created_at: row.created_at ? new Date(row.created_at) : undefined,
            updated_at: row.updated_at ? new Date(row.updated_at) : undefined,
            start_time: row.start_time ? new Date(row.start_time) : undefined,
            last_login_at: row.last_login_at ? new Date(row.last_login_at) : undefined,
            medical_notes_acknowledged_at: row.medical_notes_acknowledged_at
              ? new Date(row.medical_notes_acknowledged_at)
              : undefined,
            added_at: row.added_at ? new Date(row.added_at) : undefined
          };
        })
      );
    }
  };

  // Insert in dependency order
  await insertBatch(clients, clientsData);
  await insertBatch(treatments, treatmentsData);
  await insertBatch(colours, coloursData);
  await insertBatch(settings, settingsData);
  await insertBatch(dbVersion, dbVersionData);

  await insertBatch(appointments, appointmentsData);

  await insertBatch(appointmentTreatments, appointmentTreatmentsData);
  await insertBatch(appointmentNotes, appointmentNotesData);
  await insertBatch(clientNotes, clientNotesData);
  await insertBatch(appointmentColours, appointmentColoursData);

  // Update sync timestamps before reload
  await updateSyncTimestamps(targetTimestamp);

  window.location.reload();
}

export async function updateSyncTimestamps(targetTimestamp?: string) {
  const nowIso = new Date().toISOString();
  console.log(`[TNR-INFO] Updating sync timestamps. Target: ${targetTimestamp || 'NOW'}`);

  // 1. Update Local
  if (typeof window !== 'undefined') {
    localStorage.setItem(LOCAL_SYNC_KEY, targetTimestamp || nowIso);
    console.log('[TNR-INFO] Local timestamp updated');
  }

  // 2. Update Cloud
  if (targetTimestamp) return;

  console.log('[TNR-INFO] Updating cloud timestamp...');
  const nowMs = Date.now();
  const nowIsoStr = new Date(nowMs).toISOString();

  // cloud_timestamp column type on the live Supabase instance:
  //   - Before supabase-v2.4.sql migration: TIMESTAMPTZ → must write ISO string
  //   - After  supabase-v2.4.sql migration: BIGINT      → can write epoch ms
  //
  // We write the ISO string unconditionally. The auto-sync reader already handles
  // both formats (ISO string → parsed to epoch ms; number → used directly).
  // After the migration is applied and the column is BIGINT, Supabase will
  // auto-cast the ISO string to a bigint via the implicit cast, or we can switch
  // back to nowMs at that point.
  const cloudTimestampValue = nowIsoStr;

  const { data: existingRow, error: readError } = await supabase
    .from('sync_state')
    .select('id')
    .limit(1)
    .maybeSingle();

  if (readError) {
    console.error('[TNR-ERROR] Cloud timestamp read failed:', readError);
    throw new Error(`Cloud timestamp read failed: ${readError.message}`);
  }

  if (existingRow && existingRow.id) {
    const { error: updateError } = await supabase
      .from('sync_state')
      .update({ cloud_timestamp: cloudTimestampValue })
      .eq('id', existingRow.id);

    if (updateError) {
      console.error('[TNR-ERROR] Cloud timestamp update failed:', updateError);
      throw new Error(`Cloud timestamp update failed: ${updateError.message}`);
    } else {
      console.log('[TNR-INFO] Cloud timestamp update succeeded (existing row).');
    }
  } else {
    const { error: insertError } = await supabase
      .from('sync_state')
      .insert({ cloud_timestamp: cloudTimestampValue, local_timestamp: 0 });

    if (insertError) {
      console.error('[TNR-ERROR] Cloud timestamp insert failed:', insertError);
      throw new Error(`Cloud timestamp insert failed: ${insertError.message}`);
    } else {
      console.log('[TNR-INFO] Cloud timestamp insert succeeded (new row).');
    }
  }
}
