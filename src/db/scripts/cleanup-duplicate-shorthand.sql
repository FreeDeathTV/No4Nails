-- =============================================================================
-- LOCAL-ONLY CLEANUP SCRIPT: Duplicate Shorthand Values in Treatments
-- =============================================================================
-- Purpose: Remove duplicate treatments keeping only the earliest row per shorthand
-- Authority: ADR-08 (Non-Mutable, Contract-Driven)
-- 
-- IMPORTANT:
-- - This script is LOCAL-ONLY (PGlite) - do NOT run on Supabase
-- - This script does NOT mutate user data beyond removing duplicates
-- - This script does NOT generate fallback values
-- - This script does NOT rewrite any remaining rows
-- =============================================================================

-- Step 1: List all duplicate shorthand values
-- =============================================================================
SELECT 
    shorthand,
    COUNT(*) as duplicate_count,
    ARRAY_AGG(id ORDER BY created_at) as treatment_ids,
    MIN(created_at) as earliest_created_at
FROM treatments
WHERE shorthand IS NOT NULL
GROUP BY shorthand
HAVING COUNT(*) > 1;

-- Step 2: Identify rows to DELETE (keep earliest, delete rest)
-- =============================================================================
-- This subquery finds all treatment IDs that are NOT the earliest 
-- for each shorthand value
DELETE FROM treatments
WHERE id IN (
    SELECT id FROM (
        SELECT 
            id,
            shorthand,
            created_at,
            ROW_NUMBER() OVER (PARTITION BY shorthand ORDER BY created_at) as row_num
        FROM treatments
        WHERE shorthand IS NOT NULL
    ) ranked
    WHERE row_num > 1
);

-- Step 3: Verification - Confirm no duplicates remain
-- =============================================================================
SELECT 
    shorthand,
    COUNT(*) as count
FROM treatments
WHERE shorthand IS NOT NULL
GROUP BY shorthand
HAVING COUNT(*) > 1;

-- Step 4: Final count of treatments
-- =============================================================================
SELECT COUNT(*) as total_treatments FROM treatments;

-- =============================================================================
-- END OF CLEANUP SCRIPT
-- =============================================================================
