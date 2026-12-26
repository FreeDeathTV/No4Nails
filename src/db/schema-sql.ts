/**
 * SCHEMA SQL v2.4 — Fresh-install DDL for PGlite (local) databases.
 * Authority: Data-Model.md v2.5 · ADR-05 · ADR-07 · ADR-08 · ADR-018 · ADR-022
 *
 * This string is executed once on first boot to create the local PGlite schema.
 * It must remain in exact structural alignment with src/db/schema.ts.
 *
 * Change log vs v2.3:
 *  - Added appointment_treatment_status enum (replaces bookingStatusEnum on
 *    appointment_treatments.status)
 *  - Added UNIQUE constraint on treatments.code (ADR-07/08)
 *  - Added CREATE UNIQUE INDEX treatments_code_unique_idx on treatments.code
 *  - appointments.start_time is nullable (untimed/all-day personal events, ADR-022)
 *  - appointments.is_all_day column present (ADR-022)
 */
export const SCHEMA_SQL = `
  -- -------------------------------------------------------------------------
  -- ENUM TYPES
  -- -------------------------------------------------------------------------

  DO $$ BEGIN
      CREATE TYPE booking_status AS ENUM ('draft', 'deposit_paid', 'confirmed', 'rejected', 'cancelled');
  EXCEPTION
      WHEN duplicate_object THEN null;
  END $$;

  -- appointment_treatment_status: service-delivery state for individual
  -- treatment lines within an appointment. Deliberately separate from
  -- booking_status (which tracks payment/approval at the appointment level).
  DO $$ BEGIN
      CREATE TYPE appointment_treatment_status AS ENUM ('scheduled', 'in_progress', 'completed', 'cancelled');
  EXCEPTION
      WHEN duplicate_object THEN null;
  END $$;

  DO $$ BEGIN
      CREATE TYPE colour_type AS ENUM ('gel', 'builder', 'polish', 'other');
  EXCEPTION
      WHEN duplicate_object THEN null;
  END $$;

  DO $$ BEGIN
      CREATE TYPE used_as AS ENUM ('main', 'accent', 'builder');
  EXCEPTION
      WHEN duplicate_object THEN null;
  END $$;

  -- -------------------------------------------------------------------------
  -- TABLES
  -- -------------------------------------------------------------------------

  CREATE TABLE IF NOT EXISTS clients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    initials TEXT NOT NULL,
    phone TEXT,
    notes TEXT,
    visit_count INTEGER DEFAULT 0 NOT NULL,
    preferred_rebooking_interval_weeks INTEGER,
    portal_enabled BOOLEAN DEFAULT false NOT NULL,
    login_passcode_hash TEXT,
    login_token TEXT,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
  );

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

  -- treatments.code is UNIQUE and indexed (ADR-07/08).
  -- code is write-once: assigned at creation, never changed.
  -- Seed upserts must use: .onConflictDoNothing({ target: treatments.code })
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
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    code TEXT NOT NULL,
    CONSTRAINT treatments_code_unique UNIQUE (code)
  );

  -- Explicit B-tree index for O(log n) code lookups (seed upserts, sync matching,
  -- duplicate-guard queries per ADR-019). The UNIQUE constraint above creates an
  -- implicit index in PostgreSQL, but we name it explicitly for clarity and so
  -- that application code can reference it by name.
  CREATE UNIQUE INDEX IF NOT EXISTS treatments_code_unique_idx ON treatments (code);

  CREATE TABLE IF NOT EXISTS colours (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    brand TEXT NOT NULL,
    code TEXT NOT NULL,
    name TEXT,
    type colour_type DEFAULT 'gel' NOT NULL,
    hex_value TEXT,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL
  );

  -- start_time is nullable: NULL for untimed personal notes and all-day
  -- personal events (ADR-022). Required for professional appointments.
  --
  -- is_all_day clash-detection contract (ADR-022):
  --   is_all_day = true  OR start_time IS NULL → no clash detection, buffer = 0
  --   is_all_day = false AND start_time IS NOT NULL → full clash detection
  --
  -- Business-hours validation (application layer only, not enforced by DB):
  --   When is_personal = false, start_time must fall within
  --   settings.opening_time … settings.closing_time on a working day.
  CREATE TABLE IF NOT EXISTS appointments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID REFERENCES clients(id),
    -- DEPRECATED: replaced by appointment_treatments. Retained for backward
    -- compatibility. Must not be used in new code. Remove in schema v3.0.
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

  -- status uses appointment_treatment_status (NOT booking_status).
  -- Tracks service-delivery state per treatment line, not payment/approval.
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

  CREATE TABLE IF NOT EXISTS appointment_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id UUID NOT NULL REFERENCES appointments(id),
    tag TEXT NOT NULL,
    note TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL
  );

  CREATE TABLE IF NOT EXISTS client_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID REFERENCES clients(id) NOT NULL,
    appointment_id UUID REFERENCES appointments(id),
    tag TEXT NOT NULL,
    note TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
  );

  CREATE TABLE IF NOT EXISTS appointment_colours (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id UUID REFERENCES appointments(id) NOT NULL,
    colour_id UUID REFERENCES colours(id) NOT NULL,
    used_as used_as DEFAULT 'main' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL
  );

  CREATE TABLE IF NOT EXISTS db_version (
    version INTEGER NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
  );

  -- Sync conflict-resolution singleton (ADR-05).
  -- local_timestamp / cloud_timestamp: Unix epoch ms.
  -- Sync engine must fail-fast if |local - cloud| > SYNC_DRIFT_THRESHOLD_MS.
  -- Exactly one row must exist in this table.
  CREATE TABLE IF NOT EXISTS sync_state (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    local_timestamp BIGINT,
    cloud_timestamp BIGINT
  );

  -- SYNC_LOG (ADR-024: Change Log Based Sync)
  -- Tracks all local mutations for transaction-safe sync.
  -- Every insert, update, delete operation is recorded here before being synced to cloud.
  -- This enables: audit trail, transaction-safe sync, conflict detection, data validation, rollback.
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

  -- SYNC_AUDIT (ADR-024: Audit Trail)
  -- Tracks all sync operations for debugging and rollback.
  -- Every sync operation (upload, download, conflict, validation error) is logged here.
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

  -- SYNC_LOG_CLOUD (ADR-024: Cloud Mirror)
  -- Mirror of sync_log in Supabase for replication tracking.
  -- This table exists in Supabase and tracks what changes have been uploaded from local.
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
`;
