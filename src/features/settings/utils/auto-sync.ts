import { supabase } from '@/lib/supabase/client';
import { uploadToCloud, downloadFromCloud } from './cloud-sync';
import { LOCAL_SYNC_KEY, recordSyncAudit } from './sync-helpers';
import { useSettingsStore } from '@/stores/settings-store';

const SYNC_STATE_TABLE = 'sync_state';

// Module-level flag to ensure sync runs one at a time
let isSyncRunning = false;

export async function triggerPostWriteSync() {
  // 1. Hydration Check
  const isHydrated = useSettingsStore.getState().isHydrated;
  if (!isHydrated) {
    console.warn('[TNR-WARN] Skipping post-write sync: PGlite not hydrated');
    return;
  }

  // 2. Check for unsynced mutations
  const { getUnsyncedMutations } = await import('./sync-helpers');
  const unsyncedMutations = await getUnsyncedMutations();

  if (unsyncedMutations.length === 0) {
    console.log('[TNR-INFO] AutoSync: No unsynced mutations. Skipping sync.');
    return;
  }

  console.log(`[TNR-INFO] AutoSync: Found ${unsyncedMutations.length} unsynced mutations. Starting sync.`);

  // 3. Trigger Sync
  console.log('[TNR-INFO] Post-write sync triggered');
  // Fire and forget - don't await the sync process itself in the UI thread
  runAutomaticSync();
}

export async function runAutomaticSync() {
  // Guard: Browser only
  if (typeof window === 'undefined') return;

  // Guard: Supabase not configured
  if (!supabase) {
    console.log('[TNR-INFO] AutoSync: Supabase not configured. Skipping sync.');
    return;
  }

  // Guard: Run only once at a time
  if (isSyncRunning) {
    console.log('[TNR-INFO] AutoSync: Already running. Skipping duplicate call.');
    return;
  }

  const startTime = Date.now();

  try {
    // 0. Readiness Check
    console.log('[TNR-INFO] AutoSync: Waiting for PGlite hydration...');
    let attempts = 0;
    // Poll for hydration (max 5 seconds)
    while (!useSettingsStore.getState().isHydrated && attempts < 20) {
        await new Promise(r => setTimeout(r, 250));
        attempts++;
    }

    if (!useSettingsStore.getState().isHydrated) {
        console.warn('[TNR-WARN] AutoSync: PGlite not hydrated after timeout. Aborting sync.');
        await recordSyncAudit({
          operation: 'upload',
          status: 'failed',
          errorMessage: 'PGlite not hydrated',
        });
        return;
    }
    console.log('[TNR-INFO] AutoSync: PGlite ready. Starting sync check.');

    isSyncRunning = true;

    // 1. Read Cloud Timestamp
    const { data: cloudData, error: cloudError } = await supabase
      .from(SYNC_STATE_TABLE)
      .select('cloud_timestamp')
      .limit(1)
      .maybeSingle();

    if (cloudError) {
      console.warn('[TNR-WARN] AutoSync: Cloud check failed (Offline or No Table):', cloudError.message);
      await recordSyncAudit({
        operation: 'upload',
        status: 'failed',
        errorMessage: cloudError.message,
      });
      return;
    }

    // cloud_timestamp may be stored as:
    //   - null / undefined  → never synced; treat as epoch 0
    //   - bigint / number 0 → never synced; treat as epoch 0
    //   - bigint / number > 0 → Unix epoch ms (canonical format per schema v2.4)
    //   - ISO string        → legacy format written by older sync code; parse to ms
    //
    // Only abort on genuinely unrecoverable values (negative, non-finite after all
    // parsing attempts).
    const rawCloud = cloudData?.cloud_timestamp ?? null;

    let cloudTime = 0;
    if (rawCloud == null) {
      // null / undefined → never synced
      cloudTime = 0;
    } else if (typeof rawCloud === 'string') {
      // Legacy: ISO timestamp string stored instead of bigint epoch ms.
      // Parse it to epoch ms so the comparison still works correctly.
      const parsed = new Date(rawCloud).getTime();
      if (!Number.isFinite(parsed) || parsed < 0) {
        console.warn('[TNR-WARN] AutoSync: Unparseable cloud timestamp string — aborting sync.', 'rawCloud:', rawCloud);
        return;
      }
      cloudTime = parsed;
    } else {
      cloudTime = Number(rawCloud);
      if (!Number.isFinite(cloudTime) || cloudTime < 0) {
        console.warn('[TNR-WARN] AutoSync: Invalid cloud timestamp value — aborting sync.', 'rawCloud:', rawCloud);
        return;
      }
    }

    // cloudTime === 0 is valid: cloud has never been synced. Log and continue.
    const cloudLabel = cloudTime === 0
      ? 'never synced (epoch 0)'
      : new Date(cloudTime).toISOString();
    console.log(`[TNR-INFO] AutoSync: Cloud timestamp: ${cloudLabel} (${cloudTime})`);

    // 2. Read Local Timestamp
    // localStr missing = first boot / cleared storage → treat as 0 (never synced).
    const localStr = localStorage.getItem(LOCAL_SYNC_KEY);
    const localTime = localStr ? new Date(localStr).getTime() : 0;

    if (!Number.isFinite(localTime) || localTime < 0) {
      console.warn('[TNR-WARN] AutoSync: Invalid local timestamp value (corrupt) — skipping sync');
      return;
    }

    const localLabel = localTime === 0
      ? 'never synced (epoch 0)'
      : new Date(localTime).toISOString();
    console.log(`[TNR-INFO] AutoSync: Local timestamp: ${localLabel} (${localTime})`);

    // 3. Compare
    if (cloudTime > localTime) {
      console.log('[TNR-INFO] AutoSync: Cloud is newer. Downloading...');
      // Case A: Cloud > Local
      // Pass cloud time to set local timestamp strictly to cloud time
      await downloadFromCloud(new Date(cloudTime).toISOString());
      await recordSyncAudit({
        operation: 'download',
        status: 'success',
        recordsAffected: 0, // Will be updated by download function
      });
      
    } else if (localTime > cloudTime) {
      console.log('[TNR-INFO] AutoSync: Local is newer. Uploading...');

      // Always load a fresh copy to avoid stale Fast Refresh references
      await (async () => {
        const { uploadToCloud } = await import('./cloud-sync');
        return uploadToCloud();
      })();
      await recordSyncAudit({
        operation: 'upload',
        status: 'success',
        recordsAffected: 0, // Will be updated by upload function
      });
      
    } else {
      console.log('[TNR-INFO] AutoSync: In sync.');
      await recordSyncAudit({
        operation: 'upload',
        status: 'success',
        recordsAffected: 0,
      });
    }

    const duration = Date.now() - startTime;
    console.log(`[TNR-INFO] AutoSync: Sync completed in ${duration}ms`);

  } catch (error) {
    // Silent fail as requested
    console.error('[TNR-ERROR] AutoSync: Error during sync loop', error);
    await recordSyncAudit({
      operation: 'upload',
      status: 'failed',
      errorMessage: error instanceof Error ? error.message : 'Unknown error',
    });
  } finally {
    isSyncRunning = false;
  }
}
