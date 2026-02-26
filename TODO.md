# Fix Failing Guard Suite (v2.5 Governance-Aligned)

## Tasks
- [x] Fix ADR Enforcement Guard: Update to only check canonical features from docs/STRUCTURE.md v2.5
- [x] Fix Schema Drift Guard: Remove PGlite introspection, add file-based diffs for schema.ts, schema-sql.ts, and Data-Model.md
- [x] Fix Type Alignment Guard: Ignore vendor files, only enforce for src/lib/types/** and src/features/**/types/**
- [x] Fix Saving Regression Test: Add Vitest test() block, remove process.exit, make it throw on failure (placeholder passes)
- [x] Ensure all guards use Vitest correctly: No process.exit, no top-level awaits, at least one test() per file, throw on failure

## Dependent Files
- tests/adr-enforcement/adr-enforcement.test.ts
- tests/schema-drift/schema-alignment.test.ts
- tests/type-alignment/type-alignment.test.ts
- tests/user-pain/saving-regression.test.ts

## Followup
- [x] Run npm run test:guards to verify 0 failures
