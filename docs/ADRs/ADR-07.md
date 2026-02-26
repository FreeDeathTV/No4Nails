ADR‑07 — Introduce Stable Treatment Code Identifier
Status
Accepted

Context
The treatments domain currently lacks a stable, unique identifier that persists across seed runs, user edits, backups, and sync cycles.

Historically:

- Seeded treatments were inserted based on positional or implicit assumptions (e.g. “first boot”).
- Seed scripts reinserted rows on every app boot when the table appeared “empty enough”.
- User edits to seeded treatments (e.g. HG-TIPS price 10 → 20) were at risk of being overwritten or duplicated by later seed runs.
- Supabase sync could not reliably match treatments between local PGlite and the cloud mirror because there was no deterministic, non-changing identifier.

This led to:

- Duplicate treatments with the same business meaning.
- Conflicting prices and durations for what should be the same service.
- Ambiguous mapping between local and cloud rows.
- Seeds that were unsafe to run more than once.

The system requires a permanent, non-changing identifier on the treatments table that:

- Survives seed runs and app restarts.
- Survives user edits to price, duration, category, or activity flags.
- Can be used by sync, seeds, and domain logic as the canonical match key.

Decision
A new code column is introduced on the treatments table. This field:

- Is defined as TEXT NOT NULL at the logical schema layer.
- Is UNIQUE across all treatments.
- Is the canonical identifier for each treatment.
- Is used by seeds, sync, and domain logic as the stable key.
- Never changes after creation.
- Is the conflict target for upsert operations.

The canonical contract is:

- treatments.code uniquely identifies the business meaning of a treatment (e.g. “BIAB-NAT”, “HG-TIPS”).
- code is assigned at creation and must not be updated.
- All platform-generated treatments (seed data) must define a code.
- All sync and replication logic must resolve treatments by code, not by mutable fields such as name, price, or category.
- Seed logic must insert by code and never overwrite an existing row that already has that code.

Rationale
Introducing a permanent, stable treatments.code field:

- Provides a deterministic join key between:
  - Local PGlite treatments
  - Supabase treatments
  - Static seed definitions in seed-treatments.ts
- Makes all seeding operations idempotent and safe to repeat.
- Ensures that user edits (price, duration, category, is_active) become the permanent truth once persisted.
- Prevents the reintroduction of “default” values after a user has customised a treatment.
- Eliminates ambiguity when matching treatments across devices and backups.
- Creates a stable anchor for future features (e.g. packages, pricing tiers, analytics, colour palettes) that need to reference treatments by a non-changing identifier.

This aligns with:

- PGlite as the local source of truth.
- Supabase as a replication target only.
- ADR 015 and ADR 016 requirements for deterministic, schema-aligned sync.

Migration Plan
The migration plan for existing databases and deployments is:

1. Add code column to treatments:
   - ALTER TABLE treatments ADD COLUMN IF NOT EXISTS code TEXT;
2. Backfill code for all existing rows using the existing shorthand values:
   - UPDATE treatments SET code = shorthand WHERE code IS NULL AND shorthand IS NOT NULL;
3. Add a UNIQUE constraint on code:
   - ALTER TABLE treatments ADD CONSTRAINT treatments_code_unique UNIQUE (code);
4. Ensure schema-sql.ts and schema.ts both declare treatments.code:
   - schema-sql.ts: CREATE TABLE treatments (…) includes code TEXT NOT NULL in the column list for fresh installs.
   - schema.ts: treatments table includes code as a non-null text column to keep Drizzle types aligned.
5. Update seed-treatments.ts to:
   - Include code in every seed object.
   - Use insert(treatments).values(SEED_DATA).onConflictDoNothing({ target: treatments.code }).
   - Never update existing rows during seeding.
   - Never delete or recreate rows during seeding.
6. Ensure the migration is idempotent:
   - All ALTER TABLE and constraint creation statements must be guarded with IF NOT EXISTS or exception-safe DO $$ blocks.
   - Backfill logic must be safe to run even if code is already populated.

Code Changes Required
The following code changes are required and are now part of the contract:

1. Schema SQL (fresh install)
   - src/db/schema-sql.ts must define treatments with a code column:
     - code TEXT NOT NULL
   - This ensures new databases are created with the correct structure.

2. Local migration (existing installs)
   - src/db/local-migration.ts must:
     - ADD COLUMN IF NOT EXISTS code TEXT on treatments.
     - UPDATE treatments SET code = shorthand WHERE code IS NULL AND shorthand IS NOT NULL.
     - ADD CONSTRAINT treatments_code_unique UNIQUE (code) inside a DO $$ … EXCEPTION WHEN duplicate_object THEN null; block.
   - This ensures existing databases are upgraded without data loss and without failing on repeated runs.

3. Drizzle schema
   - src/db/schema.ts treatments definition must include:
     - code: text('code').notNull()
   - Treatment and NewTreatment types inferred from Drizzle must include code as a required field.
   - All treatment-related features must treat code as stable and non-null.

4. Seed logic
   - src/lib/constants/seed-treatments.ts must:
     - Provide a code for every SEED_DATA entry (e.g. code: 'BIAB-NAT').
     - Use:
       - insert(treatments)
       - .values(SEED_DATA)
       - .onConflictDoNothing({ target: treatments.code })
     - Never perform updates or deletes during seeding.
   - This guarantees:
     - Seeds only insert missing treatments.
     - Existing rows (including user-edited rows) are not touched by seeds.

5. Treatment domain store
   - src/stores/treatment-store.ts must:
     - Select treatments via Drizzle so that code is loaded along with other fields.
     - Expose code to the UI and domain logic as part of the Treatment type.
   - Any future logic that needs a stable identifier for a treatment must use code, not name or shorthand, as the primary match key.

6. Sync and backup utilities
   - Sync and backup code that reasons about treatments across systems must:
     - Use treatments.code as the join key where a stable identifier is required.
   - Local and cloud records representing the same business treatment must share the same code.

Risks
The main risks introduced by this decision are:

- Existing duplicate shorthand values:
  - If two legacy treatments share the same shorthand, backfilling code from shorthand could cause a UNIQUE constraint violation.
  - Mitigation: detect and resolve duplicate shorthand rows before enforcing the UNIQUE constraint in production data.
- Incorrect manual edits to code:
  - If code is manually edited in a debugging session or external tool, the stable identity contract can be broken.
  - Mitigation: treat code as write-once business identity; operational docs must instruct developers not to change code on existing rows.
- Misaligned seeds:
  - If future seed data introduces a code that clashes with an existing user-created treatment, the insert will be ignored (onConflictDoNothing).
  - Mitigation: treat the seed code list as reserved; new codes must be coordinated centrally.

Rollback Plan
If this decision must be rolled back:

1. Remove unique enforcement:
   - Drop the treatments_code_unique constraint from treatments.
2. Deprecate code usage:
   - Stop using treatments.code in seeds, sync, and domain logic.
3. Optionally drop the column:
   - ALTER TABLE treatments DROP COLUMN code; (only after all code references are removed).

Rollback should be treated as high-risk and avoided; any rollback must be accompanied by a replacement identifier strategy to avoid reintroducing duplication and sync ambiguity.

Final Contract Rules
The following rules are permanent and must be enforced by all future code:

1. treatments.code is the stable, canonical identifier for treatments.
2. code is TEXT NOT NULL at the logical schema layer and UNIQUE across all treatments.
3. code is assigned at creation time and must never change for an existing row.
4. Seeded treatments:
   - Must define a code.
   - Must be inserted via .onConflictDoNothing({ target: treatments.code }).
   - Must never overwrite user changes.
   - Must never recreate deleted treatments.
5. User edits to a treatment (e.g. price_default, service_duration_minutes, category, is_active) become the permanent truth and must not be reverted by seeds or sync.
6. Sync, backup, and cross-system matching logic must:
   - Use treatments.code as the primary match key.
   - Never rely on mutable fields like name or price for identity.
7. All new features that need a stable reference to a treatment (packages, pricing tiers, colour palettes, analytics) must key on treatments.code.

Any future change that relaxes or modifies these rules requires a new ADR that explicitly supersedes ADR‑07.

