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
    created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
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

  -- Checkout (ADR-028). Added separately so diaries made before it gain the columns.
  -- completed_at is NULL until payment is taken. Money is in pence.
  ALTER TABLE appointments ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
  ALTER TABLE appointments ADD COLUMN IF NOT EXISTS amount_paid INTEGER;
  ALTER TABLE appointments ADD COLUMN IF NOT EXISTS discount INTEGER;
  ALTER TABLE appointments ADD COLUMN IF NOT EXISTS payment_method TEXT;

  -- Client booking (ADR-029). One row while the page is switched on. Holds the only key that opens requests.
  ALTER TABLE appointments ADD COLUMN IF NOT EXISTS online_request_id TEXT;

  CREATE TABLE IF NOT EXISTS online_booking (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    shop_id TEXT NOT NULL,
    public_key TEXT NOT NULL,
    private_key TEXT NOT NULL,
    owner_secret TEXT NOT NULL,
    shop_name TEXT NOT NULL,
    notice_minutes INTEGER NOT NULL,
    weeks_ahead INTEGER NOT NULL
  );
  ALTER TABLE online_booking ADD COLUMN IF NOT EXISTS contact TEXT DEFAULT '' NOT NULL;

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

  CREATE INDEX IF NOT EXISTS idx_appointments_start_time ON appointments (start_time);
  CREATE INDEX IF NOT EXISTS idx_appointment_treatments_appointment ON appointment_treatments (appointment_id);
`;
