import { getDb } from '@/db';
import { supabase } from '@/lib/supabase/client';
import { useSettingsStore } from '@/stores/settings-store';
import { SCHEMA_SQL } from '@/db/schema-sql';
import { 
  LOCAL_SYNC_KEY, 
  recordMutation, 
  generateChecksum, 
  markMutationsAsSynced,
  getUnsyncedMutations,
  recordSyncAudit
} from './sync-helpers';
import { isElectronEnvironment } from '@/lib/environment';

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
 * 
 * ADR-024: Robust Sync Architecture — Change Log Based, Transaction Safe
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
    const unsyncedMutations = await getUnsyncedMutations();
    
    if (unsyncedMutations.length === 0) {
      console.log('[TNR-INFO] No unsynced mutations found. Skipping upload.');
      // Record audit for successful no-op
      await recordSyncAudit({
        operation: 'upload',
        status: 'success',
        recordsAffected: 0
      });
      return true;
    }

    console.log(`[TNR-INFO] Found ${unsyncedMutations.length} unsynced mutations for upload.`);
    
    // 2. Split into batches (max 100 per ADR-024)
    const batchSize = 100;
    const batches = [];
    for (let i = 0; i < unsyncedMutations.length; i += batchSize) {
      batches.push(unsyncedMutations.slice(i, i + batchSize));
    }
    
    let totalRecordsUploaded = 0;
    const batchStartTime = new Date();
    
    // 3. Process each batch atomically
    for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
      const batch = batches[batchIndex];
      const batchId = crypto.randomUUID();
      
      console.log(`[TNR-INFO] Processing batch ${batchIndex + 1}/${batches.length} (${batch.length} mutations)...`);
      
      // Validate checksums before upload
      for (const mutation of batch) {
        if (mutation.checksum) {
          const calculatedChecksum = await generateChecksum(mutation.new_values);
          if (calculatedChecksum !== mutation.checksum) {
            console.error(`[TNR-ERROR] Checksum mismatch for mutation ${mutation.id}: expected ${mutation.checksum}, got ${calculatedChecksum}`);
            await recordSyncAudit({
              operation: 'upload',
              status: 'failed',
              errorMessage: `Checksum mismatch for mutation ${mutation.id}`
            });
            return false;
          }
        }
      }
      
      // Group mutations by table
      const mutationsByTable = new Map();
      for (const mutation of batch) {
        if (!mutationsByTable.has(mutation.table_name)) {
          mutationsByTable.set(mutation.table_name, []);
        }
        mutationsByTable.get(mutation.table_name).push(mutation);
      }
      
      // Apply mutations per table
      for (const [tableName, tableMutations] of mutationsByTable) {
        const inserts = tableMutations.filter((m: any) => m.operation === 'insert');
        const updates = tableMutations.filter((m: any) => m.operation === 'update');
        const deletes = tableMutations.filter((m: any) => m.operation === 'delete');
        
        // Apply inserts
        if (inserts.length > 0) {
          const data = inserts.map((m: any) => m.new_values);
          await uploadTable(tableName, data, 'id');
          totalRecordsUploaded += inserts.length;
        }
        
        // Apply updates
        if (updates.length > 0) {
          const data = updates.map((m: any) => {
            const newValues = m.new_values as any;
            return { id: m.record_id, ...newValues };
          });
          await uploadTable(tableName, data, 'id');
          totalRecordsUploaded += updates.length;
        }
        
        // Apply deletes (soft delete)
        if (deletes.length > 0) {
          for (const mutation of deletes) {
            await supabase
              .from(tableName)
              .update({ deleted_at: new Date().toISOString() })
              .eq('id', mutation.record_id);
          }
          totalRecordsUploaded += deletes.length;
        }
      }
      
      // Log mutations to sync_log_cloud
      for (const mutation of batch) {
        await supabase.from('sync_log_cloud').insert({
          operation: mutation.operation,
          table_name: mutation.table_name,
          record_id: mutation.record_id,
          old_values: mutation.old_values,
          new_values: mutation.new_values,
          created_at: mutation.created_at,
          checksum: mutation.checksum
        });
      }
      
      // Mark batch mutations as synced
      await markMutationsAsSynced(batchId, new Date());
    }
    
    // Update timestamps only if all batches succeeded
    await updateSyncTimestamps();
    
    const durationMs = Date.now() - batchStartTime.getTime();
    await recordSyncAudit({
      operation: 'upload',
      status: 'success',
      recordsAffected: totalRecordsUploaded,
      batchId: crypto.randomUUID()
    });
    
    console.log(`[TNR-INFO] Upload completed successfully. ${totalRecordsUploaded} records uploaded in ${batches.length} batches.`);
    return true;
  } catch (error) {
    console.error('[TNR-ERROR] Upload failed:', error);
    await recordSyncAudit({
      operation: 'upload',
      status: 'failed',
      errorMessage: error instanceof Error ? error.message : 'Unknown error'
    });
    return false;
  }
}

/**
 * Downloads all data from Supabase and replaces the local PGlite database.
 * 
 * ADR-024: Robust Sync Architecture — Change Log Based, Transaction Safe
 */
export async function downloadFromCloud(targetTimestamp?: string) {
  const downloadStartTime = new Date();
  
  try {
    // 1. Fetch cloud_timestamp from Supabase sync_state table
    const { data: syncState, error: syncError } = await supabase
      .from('sync_state')
      .select('cloud_timestamp')
      .limit(1)
      .maybeSingle();

    if (syncError) {
      console.error('[TNR-ERROR] Failed to fetch cloud_timestamp:', syncError);
      throw new Error(`Failed to fetch cloud_timestamp: ${syncError.message}`);
    }

    const cloudTimestamp = syncState?.cloud_timestamp;
    if (!cloudTimestamp) {
      console.error('[TNR-ERROR] No cloud_timestamp found in sync_state table');
      throw new Error('No cloud_timestamp found in sync_state table');
    }

    // 2. Fetch all user data from Supabase in parallel
    const fetchTable = async (tableName: string, singleton?: boolean) => {
      const query = singleton
        ? supabase.from(tableName).select('*').limit(1)
        : supabase.from(tableName).select('*');
      const { data, error } = await query;
      if (error) {
        console.error(`[TNR-ERROR] Error fetching ${tableName}:`, error);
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

    const recordCount = [
      clientsData.length, treatmentsData.length, coloursData.length,
      settingsData.length, dbVersionData.length, appointmentsData.length,
      appointmentTreatmentsData.length, appointmentNotesData.length,
      clientNotesData.length, appointmentColoursData.length
    ].reduce((sum, count) => sum + count, 0);

    console.log(`[TNR-INFO] Downloaded ${recordCount} records from Supabase`);

    // 3. Handle environment-specific data loading
    if (isElectronEnvironment()) {
      // Electron environment - use local PGLite
      const client = (window as any).__pglite_client;
      if (!client) throw new Error('PGlite client not found');

      await client.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
      await client.exec(SCHEMA_SQL);

      const db = await getDb();
      if (!db) throw new Error('Database not initialized');

      // 4. Normalize and insert data in dependency order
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

      const insertBatch = async (tableName: string, rows: any[]) => {
        if (rows && rows.length > 0) {
          // Enforce singleton for settings table
          const effectiveRows = tableName === 'settings' && rows.length > 1 ? [rows[0]] : rows;

          // Use bridge for database operations
          const bridge = (window as any).dbBridge;
          if (!bridge) throw new Error('Database bridge not available');

          for (const row of effectiveRows) {
            // Normalize status fields
            const normalized: any = { ...row };

            if (tableName === 'appointments') {
              const raw = (row as any).booking_status ?? (row as any).status;
              normalized.booking_status = normalizeBookingStatus(raw);
            }

            if (tableName === 'appointment_treatments') {
              const raw = (row as any).status;
              normalized.status = normalizeTreatmentStatus(raw);
            }

            // Convert dates to ISO strings for SQL
            const rowWithDates = {
              ...normalized,
              created_at: row.created_at ? new Date(row.created_at).toISOString() : undefined,
              updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
              start_time: row.start_time ? new Date(row.start_time).toISOString() : undefined,
              last_login_at: row.last_login_at ? new Date(row.last_login_at).toISOString() : undefined,
              medical_notes_acknowledged_at: row.medical_notes_acknowledged_at
                ? new Date(row.medical_notes_acknowledged_at).toISOString()
                : undefined,
              added_at: row.added_at ? new Date(row.added_at).toISOString() : undefined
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

            await bridge.exec(`INSERT INTO ${tableName} (${columns}) VALUES (${values})`);
          }
        }
      };

      // Insert in dependency order
      await insertBatch('clients', clientsData);
      await insertBatch('treatments', treatmentsData);
      await insertBatch('colours', coloursData);
      await insertBatch('settings', settingsData);
      await insertBatch('db_version', dbVersionData);
      await insertBatch('appointments', appointmentsData);
      await insertBatch('appointment_treatments', appointmentTreatmentsData);
      await insertBatch('appointment_notes', appointmentNotesData);
      await insertBatch('client_notes', clientNotesData);
      await insertBatch('appointment_colours', appointmentColoursData);

      // 5. Update sync timestamps
      await updateSyncTimestamps(cloudTimestamp);

      // 6. Record audit trail
      const durationMs = Date.now() - downloadStartTime.getTime();
      await recordSyncAudit({
        operation: 'download',
        status: 'success',
        recordsAffected: recordCount,
        batchId: crypto.randomUUID()
      });

      console.log(`[TNR-INFO] Download completed successfully. ${recordCount} records processed in ${durationMs}ms`);

      // 7. Reload the application
      window.location.reload();
    } else {
      // Localhost development - data is already in Supabase, just update sync timestamps
      console.log('[TNR-INFO] Localhost environment: Data already in Supabase, updating timestamps only');
      
      // Update sync timestamps
      await updateSyncTimestamps(cloudTimestamp);

      // Record audit trail
      const durationMs = Date.now() - downloadStartTime.getTime();
      await recordSyncAudit({
        operation: 'download',
        status: 'success',
        recordsAffected: recordCount,
        batchId: crypto.randomUUID()
      });

      console.log(`[TNR-INFO] Download completed successfully. ${recordCount} records already in Supabase, processed in ${durationMs}ms`);
    }

    return true;
  } catch (error) {
    console.error('[TNR-ERROR] Download failed:', error);
    await recordSyncAudit({
      operation: 'download',
      status: 'failed',
      errorMessage: error instanceof Error ? error.message : 'Unknown error'
    });
    return false;
  }
}

/**
 * Updates sync timestamps in both local storage and Supabase.
 * 
 * ADR-024: Robust Sync Architecture — Change Log Based, Transaction Safe
 * 
 * @param targetTimestamp - Optional target timestamp (ISO string) to set.
 *                         If provided, only updates local storage.
 *                         If not provided, updates both local and cloud timestamps.
 */
export async function updateSyncTimestamps(targetTimestamp?: string) {
  const nowIso = new Date().toISOString();
  console.log(`[TNR-INFO] Updating sync timestamps. Target: ${targetTimestamp || 'NOW'}`);

  // 1. Update Local
  if (typeof window !== 'undefined') {
    localStorage.setItem(LOCAL_SYNC_KEY, targetTimestamp || nowIso);
    console.log('[TNR-INFO] Local timestamp updated');
  }

  // 2. Update Cloud (only if no targetTimestamp provided)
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