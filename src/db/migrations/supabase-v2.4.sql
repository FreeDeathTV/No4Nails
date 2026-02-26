-- =============================================================================
-- Supabase Migration v2.4 — The Nail Room at No4
-- =============================================================================
-- Authority: Data-Model.md v2.5 · ADR-05 · ADR-07 · ADR-08 · ADR-022
--
-- APPLY THIS MIGRATION TO YOUR LIVE SUPABASE INSTANCE:
--   Supabase Dashboard → SQL Editor → paste and run this file.
--
-- What this migration does:
--   1. Drops the legacy settings_singleton_trigger (blocks all INSERT on settings,
--      preventing sync from uploading settings data).
--   2. Drops the enforce_settings_singleton() trigger function.
--   3. Adds appointment_treatment_status enum (if not exists).
--   4. Migrates appointment_treatments.status from booking_status → appointment_treatment_status.
--   5. Adds UNIQUE constraint + index on treatments.code (if not exists).
--   6. Adds appointments.is_all_day column (if not exists).
--   7. Makes appointments.start_time nullable (untimed/all-day events, ADR-022).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. DROP LEGACY SINGLETON TRIGGER
-- ---------------------------------------------------------------------------
-- This trigger was blocking all INSERT operations on the settings table,
-- preventing sync from uploading settings data (error P0001).
-- The singleton constraint is now enforced at the application layer only.

DROP TRIGGER IF EXISTS settings_singleton_trigger ON public.settings;
DROP FUNCTION IF EXISTS public.enforce_settings_singleton();

-- ---------------------------------------------------------------------------
-- 2. appointment_treatment_status ENUM
-- ---------------------------------------------------------------------------

DO $$ BEGIN
    CREATE TYPE appointment_treatment_status AS ENUM ('scheduled', 'in_progress', 'completed', 'cancelled');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- ---------------------------------------------------------------------------
-- 3. MIGRATE appointment_treatments.status
-- ---------------------------------------------------------------------------
-- Normalise any legacy booking_status values before changing the column type.

UPDATE public.appointment_treatments
SET status = CASE
    WHEN status IN ('scheduled', 'in_progress', 'completed', 'cancelled') THEN status
    WHEN status IN ('confirmed', 'draft', 'deposit_paid')                  THEN 'scheduled'
    WHEN status = 'rejected'                                                THEN 'cancelled'
    WHEN status = 'pending'                                                 THEN 'scheduled'
    ELSE 'scheduled'
END
WHERE status IS NOT NULL;

-- Change column type from booking_status → appointment_treatment_status.
-- Cast via TEXT to avoid direct enum-to-enum cast restriction.
ALTER TABLE public.appointment_treatments
    ALTER COLUMN status TYPE appointment_treatment_status
    USING status::TEXT::appointment_treatment_status;

ALTER TABLE public.appointment_treatments
    ALTER COLUMN status SET DEFAULT 'scheduled';

-- ---------------------------------------------------------------------------
-- 4. treatments.code UNIQUE constraint + index
-- ---------------------------------------------------------------------------

ALTER TABLE public.treatments
    ADD COLUMN IF NOT EXISTS code TEXT;

-- Backfill any NULL codes from shorthand before enforcing NOT NULL / UNIQUE.
UPDATE public.treatments
SET code = shorthand
WHERE code IS NULL AND shorthand IS NOT NULL;

DO $$
BEGIN
    ALTER TABLE public.treatments ADD CONSTRAINT treatments_code_unique UNIQUE (code);
EXCEPTION
    WHEN duplicate_table THEN null;  -- constraint already exists
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS treatments_code_unique_idx ON public.treatments (code);

ALTER TABLE public.treatments
    ALTER COLUMN code SET NOT NULL;

-- ---------------------------------------------------------------------------
-- 5. appointments.is_all_day column (ADR-022)
-- ---------------------------------------------------------------------------

ALTER TABLE public.appointments
    ADD COLUMN IF NOT EXISTS is_all_day BOOLEAN DEFAULT false NOT NULL;

-- ---------------------------------------------------------------------------
-- 6. appointments.start_time nullable (ADR-022 untimed/all-day events)
-- ---------------------------------------------------------------------------

ALTER TABLE public.appointments
    ALTER COLUMN start_time DROP NOT NULL;

-- ---------------------------------------------------------------------------
-- 7. Ensure sync_state singleton row exists (ADR-05)
-- ---------------------------------------------------------------------------

INSERT INTO public.sync_state (id, local_timestamp, cloud_timestamp)
VALUES (gen_random_uuid(), 0, 0)
ON CONFLICT DO NOTHING;

-- =============================================================================
-- END OF SUPABASE MIGRATION v2.4
-- =============================================================================
