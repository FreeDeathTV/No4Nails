-- Supabase Schema Alignment v2.3 - Treatments.code (ADR-08)
-- This migration must be applied to Supabase only.
-- It validates shorthand and enforces UNIQUE + NOT NULL without mutating data.

ALTER TABLE public.treatments
  ADD COLUMN IF NOT EXISTS code text;

DO $$
DECLARE
    v_null_shorthand_count integer;
    v_duplicate_shorthand_count integer;
BEGIN
    SELECT COUNT(*) INTO v_null_shorthand_count
    FROM public.treatments
    WHERE shorthand IS NULL;

    IF v_null_shorthand_count > 0 THEN
        RAISE EXCEPTION 'ADR-08 violation (Supabase): % treatments have NULL shorthand. Fix data before migration.', v_null_shorthand_count;
    END IF;

    SELECT COUNT(*) INTO v_duplicate_shorthand_count
    FROM (
        SELECT shorthand
        FROM public.treatments
        GROUP BY shorthand
        HAVING COUNT(*) > 1
    ) dup;

    IF v_duplicate_shorthand_count > 0 THEN
        RAISE EXCEPTION 'ADR-08 violation (Supabase): % duplicate shorthand values found in treatments. Fix data before migration.', v_duplicate_shorthand_count;
    END IF;
END $$;

ALTER TABLE public.treatments
  ADD CONSTRAINT treatments_code_unique UNIQUE (code);

ALTER TABLE public.treatments
  ALTER COLUMN code SET NOT NULL;
