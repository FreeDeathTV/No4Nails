import { getDb } from '@/db';
import { syncLog, syncAudit } from '@/db/schema';
import { eq, sql } from 'drizzle-orm';

export const LOCAL_SYNC_KEY = 'local_sync_state.last_updated_at';

/**
 * Updates the local sync timestamp to the current time.
 * This should be called after ANY local PGlite mutation (insert, update, delete).
 * This ensures the auto-sync loop detects local changes on next startup.
 * 
 * @deprecated Use recordMutation() instead for ADR-024 compliance
 */
export function updateLocalTimestamp() {
  if (typeof window === 'undefined') return;

  const now = new Date().toISOString();
  localStorage.setItem(LOCAL_SYNC_KEY, now);
  // console.log('Local sync timestamp updated:', now);
}

/**
 * Records a local mutation in the sync_log table for transaction-safe sync.
 * Authority: ADR-024 (Robust Sync Architecture)
 * 
 * This function must be called for every insert, update, delete operation
 * before the transaction is committed.
 * 
 * @param params - Mutation details
 * @param params.operation - 'insert' | 'update' | 'delete'
 * @param params.table - Table name (e.g., 'appointments', 'clients')
 * @param params.recordId - UUID of the affected record
 * @param params.oldValues - Previous values (null for inserts)
 * @param params.newValues - New values (null for deletes)
 * @param params.checksum - SHA-256 checksum of new_values for validation
 */
export async function recordMutation(params: {
  operation: 'insert' | 'update' | 'delete';
  table: string;
  recordId: string;
  oldValues?: any;
  newValues?: any;
  checksum?: string;
}) {
  console.log('[TNR-DEBUG] recordMutation: Starting with params:', {
    operation: params.operation,
    table: params.table,
    recordId: params.recordId,
    hasOldValues: !!params.oldValues,
    hasNewValues: !!params.newValues,
    hasChecksum: !!params.checksum
  });

  // Use bridge for database operations
  const bridge = (window as any).dbBridge;
  if (!bridge) {
    console.warn('[TNR-WARN] recordMutation: Database bridge not available, skipping mutation tracking');
    return;
  }

  console.log('[TNR-DEBUG] recordMutation: Database bridge connection successful');

  try {
    // Generate checksum if not provided
    let checksum = params.checksum;
    if (!checksum && params.newValues) {
      console.log('[TNR-DEBUG] recordMutation: Generating checksum...');
      checksum = await generateChecksum(params.newValues);
      console.log('[TNR-DEBUG] recordMutation: Checksum generated:', checksum);
    }

    const mutation = {
      operation: params.operation,
      table_name: params.table,
      record_id: params.recordId,
      old_values: params.oldValues || null,
      new_values: params.newValues || null,
      created_at: new Date(),
      synced_at: null,
      sync_batch_id: null,
      checksum: checksum || null,
    };

    console.log('[TNR-DEBUG] recordMutation: Preparing to insert mutation...');
    
    // Convert dates to ISO strings for SQL
    const mutationWithDates = {
      ...mutation,
      created_at: mutation.created_at.toISOString(),
    };

    // Build INSERT statement
    const columns = Object.keys(mutationWithDates).join(', ');
    const values = Object.values(mutationWithDates)
      .map(value => {
        if (value === null || value === undefined) return 'NULL';
        if (typeof value === 'string') return `'${value.replace(/'/g, "''")}'`;
        if (typeof value === 'number') return value;
        if (typeof value === 'boolean') return value ? 'true' : 'false';
        return `'${JSON.stringify(value)}'`;
      })
      .join(', ');

    await bridge.exec(`INSERT INTO sync_log (${columns}) VALUES (${values})`);
    console.log(`[TNR-INFO] Mutation recorded: ${params.operation} on ${params.table} (${params.recordId})`);
  } catch (error) {
    console.error('[TNR-ERROR] Failed to record mutation:', error);
    // Re-throw the error to ensure the main operation fails if mutation tracking fails
    throw new Error(`Mutation recording failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Generates a SHA-256 checksum for data validation.
 * Authority: ADR-024 (Robust Sync Architecture)
 * 
 * @param data - Data to checksum
 * @returns SHA-256 hash as hex string
 */
export async function generateChecksum(data: any): Promise<string> {
  try {
    const json = JSON.stringify(data, Object.keys(data).sort());
    const encoder = new TextEncoder();
    const dataBuffer = encoder.encode(json);
    
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const hashBuffer = await crypto.subtle.digest('SHA-256', dataBuffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    }
    
    // Fallback for environments without crypto.subtle
    // In a real implementation, you might use a library like crypto-js
    return 'fallback-' + Math.random().toString(36).substr(2, 9);
  } catch (error) {
    console.warn('[TNR-WARN] generateChecksum: Failed to generate checksum, using fallback:', error);
    return 'checksum-error-' + Math.random().toString(36).substr(2, 9);
  }
}

/**
 * Marks mutations as synced and updates sync timestamps.
 * Authority: ADR-024 (Robust Sync Architecture)
 * 
 * @param batchId - ID of the sync batch
 * @param syncedAt - Timestamp when sync completed
 */
export async function markMutationsAsSynced(batchId: string, syncedAt: Date) {
  // Use bridge for database operations
  const bridge = (window as any).dbBridge;
  if (!bridge) return;

  await bridge.exec(`
    UPDATE sync_log 
    SET synced_at = '${syncedAt.toISOString()}', sync_batch_id = '${batchId}'
    WHERE sync_batch_id = '${batchId}'
  `);
}

/**
 * Gets unsynced mutations for upload.
 * Authority: ADR-024 (Robust Sync Architecture)
 * 
 * @returns Array of unsynced mutations
 */
export async function getUnsyncedMutations() {
  // Use bridge for database operations
  const bridge = (window as any).dbBridge;
  if (!bridge) return [];

  const result = await bridge.query(`
    SELECT * FROM sync_log 
    WHERE synced_at IS NULL 
    ORDER BY created_at
  `);

  return result.rows;
}

/**
 * Records a sync operation in the audit log.
 * Authority: ADR-024 (Robust Sync Architecture)
 * 
 * @param params - Sync operation details
 */
export async function recordSyncAudit(params: {
  operation: 'upload' | 'download' | 'conflict' | 'validation_error';
  status: 'success' | 'failed' | 'partial';
  recordsAffected?: number;
  errorMessage?: string;
  batchId?: string;
}) {
  // Use bridge for database operations
  const bridge = (window as any).dbBridge;
  if (!bridge) return;

  const audit = {
    operation: params.operation,
    status: params.status,
    records_affected: params.recordsAffected || 0,
    error_message: params.errorMessage || null,
    started_at: new Date(),
    completed_at: new Date(),
    duration_ms: 0, // Will be calculated
    batch_id: params.batchId || null,
  };

  // Convert dates to ISO strings for SQL
  const auditWithDates = {
    ...audit,
    started_at: audit.started_at.toISOString(),
    completed_at: audit.completed_at.toISOString(),
  };

  // Build INSERT statement
  const columns = Object.keys(auditWithDates).join(', ');
  const values = Object.values(auditWithDates)
    .map(value => {
      if (value === null || value === undefined) return 'NULL';
      if (typeof value === 'string') return `'${value.replace(/'/g, "''")}'`;
      if (typeof value === 'number') return value;
      if (typeof value === 'boolean') return value ? 'true' : 'false';
      return `'${JSON.stringify(value)}'`;
    })
    .join(', ');

  await bridge.exec(`INSERT INTO sync_audit (${columns}) VALUES (${values})`);
}
