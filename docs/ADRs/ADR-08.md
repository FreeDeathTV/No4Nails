ADR-08 — Introduce Stable Treatment Code Identifier (Non-Mutable, Contract-Driven)
Status
Accepted

Context
The treatments domain currently lacks a stable, unique identifier that persists across seed runs, user edits, and sync cycles.

Historically:

- Seeded treatments were inserted based on positional or implicit assumptions (for example, “first boot”).
- Seed scripts reinserted rows on every app boot whenever the table appeared “empty enough”.
- User edits to seeded treatments (for example, HG-TIPS price 10 → 20) were at risk of being overwritten or conflicted with later seed runs.
- Sync attempts between local PGlite and Supabase could not reliably match treatments because there was no deterministic, non-changing identifier.

This led to:

- Duplicate treatments representing the same business service.
- Conflicting prices and durations for what should be the same treatment.
- Ambiguous mapping between local and cloud records.
- Seeds that were unsafe to run more than once without side effects.

The system requires a permanent, non-changing identifier on the treatments table that:

- Survives seed runs and app restarts.
- Survives user edits to price, duration, category, colour palette association, and activity flags.
- Can be used by sync, seeds, and domain logic as the canonical, deterministic match key.

Critical Rule
Migrations must NEVER rewrite, mutate, or “fix” existing user data. No deduplication, no fallback rewriting, no auto-corrections. All data integrity must come from architectural rules and explicit contracts, not from data surgery.

If the current data violates the contract (for example, missing shorthand or duplicate shorthand), migrations must fail loudly with a clear error so the operator can fix the data manually.

Decision
A new code column is introduced on the treatments table. This field:

- Is TEXT NOT NULL at the logical schema layer.
- Is UNIQUE across all treatments.
- Is the canonical identifier for each treatment.
- Is used by seeds, sync, and domain logic as the stable key.
- Never changes after creation.
- Is the conflict target for upsert operations.

This ADR clarifies and tightens the contract around the code field:

- code is write-once at creation time.
- Migrations and seeds must not modify existing code values on rows that already have a code.
- Data problems (for example, duplicate shorthand) are surfaced as migration failures, not auto-fixed by code.

Migration Rules
The introduction of the code field must follow these rules:

1. Add code column to treatments.
   - Schema SQL must define code TEXT NOT NULL for fresh installs.
   - Migration SQL must add code as a nullable column for existing installs, then validate and backfill safely.

2. Backfill code ONLY for rows that have a valid shorthand value.
   - A “valid” shorthand is non-null and non-empty.
   - For any row with code IS NULL and shorthand IS NOT NULL, set code = shorthand.
   - Rows that already have a non-null code must not be modified.

3. If any row has NULL shorthand, the migration must FAIL with a clear error.
   - The migration must not invent or guess a shorthand.
   - The error message must instruct the operator to fix treatments.shorthand manually before re-running the migration.

4. If any duplicate shorthand exists, the migration must FAIL with a clear error.
   - The migration must not deduplicate rows, merge records, or rewrite codes.
   - The error must instruct the operator to resolve duplicate shorthand values manually (for example, by correcting or merging treatments in the app) before re-running.

5. Do NOT rewrite or mutate any existing row to “fix” duplicates.
   - No rewriting of code for existing rows.
   - No fallback of code to id::text or any other generated value for rows that already have a code.
   - No automatic deletes of duplicate rows.

6. After validation passes, add UNIQUE(code).
   - Enforce a UNIQUE constraint on treatments.code.
   - If the constraint creation fails, the error should be treated as a hard failure of the migration.

7. Update Drizzle schema to require code.
   - src/db/schema-sql.ts must declare code TEXT NOT NULL for the treatments table.
   - src/db/schema.ts must declare code: text('code').notNull() on the treatments table.
   - Treatment and NewTreatment types must include code as a required field.

8. Update seed-treatments.ts to:
   - Include code in every seed object.
   - Use .onConflictDoNothing({ target: treatments.code }) when inserting.
   - Never overwrite user changes (no UPDATEs in seed logic).
   - Never recreate deleted seeds:
     - Seed logic must only run against an empty treatments table.
     - If any treatments already exist, the seeding function must be a no-op.

9. Update treatment-store.ts to select and use code.
   - The Treatment type exposed to the UI must include code.
   - The domain store must hydrate treatments from the database via Drizzle so that code is always present.
   - Any future logic that needs a stable identifier for treatments must use code, not name or shorthand, as the identity key.

Consequences

- Seeds become idempotent and safe to run repeatedly on an already-initialised database:
  - On a fresh install, seeds create the default treatments with stable codes.
  - On subsequent boots, seeding becomes a no-op once treatments exist; user edits are never overwritten.

- User edits permanently override seed defaults:
  - Once created, a treatment’s mutable fields (price_default, service_duration_minutes, category, is_active, colour_ids) can be changed by the user.
  - Seeds and migrations never revert these fields to defaults.

- No more duplicate treatments for the same business concept:
  - Duplicate shorthand values are treated as a schema violation and cause the migration to fail.
  - The operator must resolve duplicates manually, ensuring each treatment has a unique shorthand and code.

- Sync can reliably match treatments between local and cloud:
  - Supabase and PGlite mirror the same treatments table structure, including code.
  - Sync and backup utilities can use code as the deterministic join key.

- Migrations remain deterministic and never mutate user data:
  - Migrations that introduce or enforce the code contract only:
    - Validate existing data.
    - Backfill code from valid shorthand for rows that do not already have code.
    - Enforce structural constraints (UNIQUE, NOT NULL).
  - Any data errors are surfaced as explicit failures to be fixed out-of-band.

Contract Summary

- treatments.code is the permanent, canonical identifier for treatments.
- code is TEXT NOT NULL and UNIQUE across all treatments.
- code is assigned exactly once at creation time and must never change for an existing row.
- Seeds:
  - Must define code for every seeded treatment.
  - Must insert using .onConflictDoNothing({ target: treatments.code }).
  - Must not overwrite user changes.
  - Must not recreate deleted treatments on non-empty databases.
- Migrations:
  - Must never rewrite, “fix”, or deduplicate user data.
  - Must fail if shorthand is missing or duplicated.
  - Must not alter existing code values.
- Any future ADRs that propose changes to the treatments.code rules must explicitly state how they relate to ADR-08 and whether they supersede or extend this contract.

