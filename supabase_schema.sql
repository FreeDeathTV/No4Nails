-- =============================================================================
-- SUPABASE SCHEMA v2.4 — The Nail Room at No4
-- =============================================================================
-- Authority: Data-Model.md v2.5 · ADR-05 · ADR-07 · ADR-08 · ADR-015 · ADR-016
--            ADR-018 · ADR-022
--
-- This file defines the canonical Supabase schema (cloud mirror).
-- Supabase is a REPLICATION TARGET, not the authoritative source.
-- The authoritative source is src/db/schema.ts (PGlite / Drizzle).
--
-- IMPORTANT:
--   - This schema must match src/db/schema-sql.ts and src/db/schema.ts exactly.
--   - Apply incremental migrations from src/db/migrations/ AFTER this schema
--     on existing Supabase instances.
--
-- Change log vs v2.3:
--   - Added appointment_treatment_status enum (replaces booking_status on
--     appointment_treatments.status — see rationale in schema.ts)
--   - Added UNIQUE constraint + named index on treatments.code (ADR-07/08)
--   - appointments.start_time is nullable (untimed/all-day personal events, ADR-022)
--   - appointments.is_all_day column added (ADR-022)
--   - appointment_treatments.status now uses appointment_treatment_status enum
-- =============================================================================

-- ---------------------------------------------------------------------------
-- ENUM TYPES
-- ---------------------------------------------------------------------------

DO $$ BEGIN
    CREATE TYPE booking_status AS ENUM ('draft', 'deposit_paid', 'confirmed', 'rejected', 'cancelled');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- appointment_treatment_status: service-delivery state for individual treatment
-- lines. Deliberately separate from booking_status (payment/approval lifecycle).
-- 'draft' / 'deposit_paid' / 'rejected' have no meaning at the treatment-line level.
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

-- ---------------------------------------------------------------------------
-- TABLES
-- ---------------------------------------------------------------------------

-- Sync conflict-resolution singleton (ADR-05).
-- local_timestamp / cloud_timestamp: Unix epoch ms.
-- Sync engine must fail-fast if |local - cloud| > SYNC_DRIFT_THRESHOLD_MS.
-- Exactly one row must exist in this table.
CREATE TABLE IF NOT EXISTS sync_state (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  local_timestamp BIGINT,
  cloud_timestamp BIGINT
);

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

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'settings_singleton_trigger'
  ) THEN
    DROP TRIGGER settings_singleton_trigger ON public.settings;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE proname = 'enforce_settings_singleton'
  ) THEN
    DROP FUNCTION public.enforce_settings_singleton();
  END IF;
END $$;

-- treatments.code is UNIQUE and indexed (ADR-07/08).
-- code is write-once: assigned at creation, never changed.
-- Seed upserts must use ON CONFLICT (code) DO NOTHING.
-- Sync and cross-system matching must key on code, not name or shorthand.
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

-- Named B-tree index for O(log n) code lookups (seed upserts, sync matching,
-- duplicate-guard queries per ADR-019).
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

-- start_time is nullable: NULL for untimed personal notes and all-day personal
-- events (ADR-022). Required for professional appointments and timed personal events.
--
-- is_all_day clash-detection contract (ADR-022):
--   is_all_day = true  OR start_time IS NULL → no clash detection, buffer = 0
--   is_all_day = false AND start_time IS NOT NULL → full clash detection
--
-- Business-hours validation (application layer only, not enforced by DB):
--   When is_personal = false, start_time must fall within
--   settings.opening_time … settings.closing_time on a working day.
--
-- treatment_id is DEPRECATED: replaced by appointment_treatments join table.
-- Retained for backward compatibility. Remove in schema v3.0.
--
-- Personal events (ADR-018/022) are stored here with is_personal = true,
-- client_id = null, treatment_id = null. No separate personal_events table exists.
CREATE TABLE IF NOT EXISTS appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID REFERENCES clients(id),
  treatment_id UUID REFERENCES treatments(id),  -- DEPRECATED: use appointment_treatments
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

-- ---------------------------------------------------------------------------
-- SEED DATA
-- ---------------------------------------------------------------------------

-- Insert initial sync_state singleton row.
INSERT INTO sync_state (id, local_timestamp, cloud_timestamp)
VALUES (gen_random_uuid(), 0, 0)
ON CONFLICT DO NOTHING;

-- =============================================================================
-- END OF SUPABASE SCHEMA v2.4
-- =============================================================================
