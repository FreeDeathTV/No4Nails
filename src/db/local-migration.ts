/**
 * LOCAL MIGRATION SQL v2.4
 * Authority: Data-Model.md v2.5 · ADR-05 · ADR-07 · ADR-08 · ADR-016 · ADR-022
 *
 * Applied to existing PGlite databases that were created before schema v2.4.
 * All statements are idempotent (IF NOT EXISTS / IF EXISTS guards throughout).
 *
 * Change log vs v2.3 migration:
 *  - Step 10: Introduce appointment_treatment_status enum and migrate
 *             appointment_treatments.status from booking_status → new enum.
 *  - Step 11: Add named UNIQUE constraint + index on treatments.code (ADR-07/08).
 */
export const MIGRATION_SQL = `
-- Migration to v2.4 (Schema Alignment)
-- Authority: ADR-016 (Forbidden Fields) · ADR-07/08 (treatments.code) ·
--            ADR-022 (is_all_day) · Data-Model.md v2.5

-- ============================================================================
-- 1. Drop harmful columns from appointments (ADR-016)
-- ============================================================================
ALTER TABLE appointments DROP COLUMN IF EXISTS end_time;
ALTER TABLE appointments DROP COLUMN IF EXISTS service_duration_minutes;
ALTER TABLE appointments DROP COLUMN IF EXISTS total_duration_minutes;
ALTER TABLE appointments DROP COLUMN IF EXISTS total_price;
ALTER TABLE appointments DROP COLUMN IF EXISTS colour_id;
-- booking_status is PRESERVED per ADR-016
ALTER TABLE appointments DROP COLUMN IF EXISTS status;

-- ============================================================================
-- 2. Fix appointments.booking_status column
-- ============================================================================

-- A. Ensure the enum exists (idempotent)
DO $$ BEGIN
    CREATE TYPE booking_status AS ENUM ('draft', 'deposit_paid', 'confirmed', 'rejected', 'cancelled');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- B. Ensure the column exists as TEXT
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS booking_status TEXT;
ALTER TABLE appointments ALTER COLUMN booking_status TYPE TEXT;

-- C. Clean all invalid values BEFORE casting
UPDATE appointments
SET booking_status =
  CASE
    WHEN booking_status IS NULL THEN 'draft'
    WHEN TRIM(LOWER(booking_status)) NOT IN ('draft', 'deposit_paid', 'confirmed', 'rejected', 'cancelled') THEN 'draft'
    ELSE TRIM(LOWER(booking_status))
  END;

-- D. Drop the default BEFORE altering the type
ALTER TABLE appointments ALTER COLUMN booking_status DROP DEFAULT;

-- E. Convert TEXT → ENUM using a USING clause
ALTER TABLE appointments
  ALTER COLUMN booking_status TYPE booking_status
  USING booking_status::booking_status;

-- F. Reapply the default AFTER the type is correct
ALTER TABLE appointments ALTER COLUMN booking_status SET DEFAULT 'draft'::booking_status;

-- G. Set NOT NULL
ALTER TABLE appointments ALTER COLUMN booking_status SET NOT NULL;

-- ============================================================================
-- 3. Add missing columns to appointments (ADR-022)
-- ============================================================================
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS is_personal BOOLEAN DEFAULT false NOT NULL;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS is_all_day  BOOLEAN DEFAULT false NOT NULL;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS updated_at  TIMESTAMPTZ DEFAULT now() NOT NULL;

-- ============================================================================
-- 4. Add missing columns to other tables
-- ============================================================================
ALTER TABLE client_notes ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now() NOT NULL;

-- ============================================================================
-- 5. Ensure sync_state table exists (ADR-05)
-- ============================================================================
CREATE TABLE IF NOT EXISTS sync_state (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    local_timestamp BIGINT,
    cloud_timestamp BIGINT
);

-- ============================================================================
-- 6. Add new sync tables (ADR-024: Change Log Based Sync)
-- ============================================================================
-- SYNC_LOG: Tracks all local mutations for transaction-safe sync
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

-- SYNC_AUDIT: Tracks all sync operations for debugging and rollback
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

-- SYNC_LOG_CLOUD: Mirror of sync_log in Supabase for replication tracking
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

-- Indexes for performance (ADR-024)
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

-- ============================================================================
-- 6. Add hex_value to colours if missing
-- ============================================================================
ALTER TABLE colours ADD COLUMN IF NOT EXISTS hex_value TEXT;

-- ============================================================================
-- 7. Add shorthand / category / colour_ids to treatments if missing
-- ============================================================================
ALTER TABLE treatments ADD COLUMN IF NOT EXISTS shorthand   TEXT;
ALTER TABLE treatments ADD COLUMN IF NOT EXISTS category    TEXT;
ALTER TABLE treatments ADD COLUMN IF NOT EXISTS colour_ids  TEXT[];

-- ============================================================================
-- 8. Add appointment_id to client_notes if missing
-- ============================================================================
ALTER TABLE client_notes ADD COLUMN IF NOT EXISTS appointment_id UUID REFERENCES appointments(id);

-- ============================================================================
-- 9. Ensure treatments.code column, UNIQUE constraint, and index (ADR-07/08)
-- ============================================================================
ALTER TABLE treatments ADD COLUMN IF NOT EXISTS code TEXT;

-- Validate data integrity before enforcing the constraint (ADR-08 rules):
--   - Fail if any treatment has NULL shorthand (cannot backfill code).
--   - Fail if any duplicate shorthand exists (would violate UNIQUE on code).
--   - Never rewrite or deduplicate existing data automatically.
DO $$ DECLARE
    v_null_shorthand_count    INTEGER;
    v_duplicate_shorthand_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO v_null_shorthand_count
    FROM treatments
    WHERE shorthand IS NULL;

    IF v_null_shorthand_count > 0 THEN
        RAISE EXCEPTION
            'ADR-08 violation: % treatment(s) have NULL shorthand. '
            'Fix treatments.shorthand manually before re-running the migration.',
            v_null_shorthand_count;
    END IF;

    SELECT COUNT(*) INTO v_duplicate_shorthand_count
    FROM (
        SELECT shorthand
        FROM treatments
        GROUP BY shorthand
        HAVING COUNT(*) > 1
    ) dup;

    IF v_duplicate_shorthand_count > 0 THEN
        RAISE EXCEPTION
            'ADR-08 violation: % duplicate shorthand value(s) found in treatments. '
            'Resolve duplicate shorthand values manually before re-running the migration.',
            v_duplicate_shorthand_count;
    END IF;
END $$;

-- Backfill code from shorthand for rows that do not yet have a code.
-- Rows that already have a non-null code are NOT modified (ADR-08).
UPDATE treatments
SET code = shorthand
WHERE code IS NULL AND shorthand IS NOT NULL;

-- Add UNIQUE constraint on treatments.code (idempotent).
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'treatments_code_unique'
    ) THEN
        ALTER TABLE treatments ADD CONSTRAINT treatments_code_unique UNIQUE (code);
    END IF;
END $$;

-- Set NOT NULL after constraint is in place.
ALTER TABLE treatments ALTER COLUMN code SET NOT NULL;

-- Add named B-tree index for O(log n) code lookups (idempotent).
-- Covers: seed upserts, sync matching, duplicate-guard queries (ADR-019).
CREATE UNIQUE INDEX IF NOT EXISTS treatments_code_unique_idx ON treatments (code);

-- ============================================================================
-- 10. Introduce appointment_treatment_status enum and migrate
--     appointment_treatments.status (v2.3 → v2.4)
-- ============================================================================

-- A. Create the new enum type (idempotent).
DO $$ BEGIN
    CREATE TYPE appointment_treatment_status AS ENUM (
        'scheduled', 'in_progress', 'completed', 'cancelled'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- B. Ensure the status column exists (may not exist on very old schemas).
ALTER TABLE appointment_treatments ADD COLUMN IF NOT EXISTS status TEXT;

-- C. Drop the default and cast the column to TEXT unconditionally.
--    This handles two cases:
--      - Old schema: column is booking_status enum → cast to TEXT first.
--      - New schema: column is already appointment_treatment_status → cast to TEXT first.
--    Either way we normalise as plain text before re-casting to the new enum.
ALTER TABLE appointment_treatments ALTER COLUMN status DROP DEFAULT;
ALTER TABLE appointment_treatments
  ALTER COLUMN status TYPE TEXT
  USING status::TEXT;

-- D. Normalise any existing values to the new enum vocabulary.
--    Old booking_status values that have no equivalent are mapped to 'scheduled'.
UPDATE appointment_treatments
SET status =
  CASE
    WHEN TRIM(LOWER(status)) IN ('scheduled', 'in_progress', 'completed', 'cancelled') THEN TRIM(LOWER(status))
    WHEN TRIM(LOWER(status)) = 'confirmed'     THEN 'scheduled'
    WHEN TRIM(LOWER(status)) = 'draft'         THEN 'scheduled'
    WHEN TRIM(LOWER(status)) = 'deposit_paid'  THEN 'scheduled'
    WHEN TRIM(LOWER(status)) = 'rejected'      THEN 'cancelled'
    ELSE 'scheduled'
  END
WHERE status IS NOT NULL;

UPDATE appointment_treatments
SET status = 'scheduled'
WHERE status IS NULL;

-- E. Cast TEXT → appointment_treatment_status.
ALTER TABLE appointment_treatments
  ALTER COLUMN status TYPE appointment_treatment_status
  USING status::appointment_treatment_status;

-- F. Reapply default and NOT NULL.
ALTER TABLE appointment_treatments
  ALTER COLUMN status SET DEFAULT 'scheduled'::appointment_treatment_status;
ALTER TABLE appointment_treatments
  ALTER COLUMN status SET NOT NULL;
`;
