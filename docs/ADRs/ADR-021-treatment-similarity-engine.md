# ADR 021: Treatment Similarity Engine (Local to Treatments Feature)

## Status
Accepted

## Date
2026-02-13

## Author
Daniel

## Context
ADR-019 (Duplicate Treatment Guard) requires the system to detect:
- Exact duplicates
- Similar treatments

before allowing a new treatment to be created.

However:
- No similarity engine exists in the codebase.
- No utility or function currently performs fuzzy comparison.
- No ADR authorises such logic.
- No global utility folder may be expanded without ADR approval.
- STRUCTURE.md forbids adding new global utilities under `/lib/utils/`.

Therefore, a similarity engine is required, but it must be implemented without violating STRUCTURE.md or introducing drift.

Related ADRs: ADR-019 (Duplicate Treatment Guard), ADR-020 (Feature-Local Modal).

## 1. Problem
The system must enforce ADR-019 by detecting both exact and similar treatments before allowing creation of a new treatment. There is currently no authorised, deterministic similarity engine scoped to the treatments feature that satisfies STRUCTURE.md and avoids global utility drift.

## 2. Decision

### 2.1 Location
- Code: `src/features/treatments/utils/similarity-engine.ts`

### 2.2 Scope
- Local to the treatments feature.
- Must NOT be imported outside treatments.
- Must NOT be moved to `/lib/utils/`.
- Must NOT create new folders.
- Must NOT modify global utilities.

### 2.3 Purpose
The similarity engine provides deterministic logic for:
- Exact duplicate detection.
- Similar treatment detection.
- Returning structured results to the form and modal.

### 2.4 API Contract
The engine must export a single named function:

```ts
export function findTreatmentConflicts(
  treatments: Treatment[],
  name: string,
  shorthand: string,
  category: string | null,
  duration: number,
  price: number
):
  | { type: 'exact'; existing: Treatment }
  | { type: 'similar'; existing: Treatment[] }
  | null;
```

### 2.5 Behaviour Rules

#### Exact Match Rules
Return `{ type: 'exact' }` if ANY of the following match:
- `name` matches case-insensitive.
- `shorthand` matches case-insensitive.

#### Similar Match Rules
Return `{ type: 'similar' }` if ALL of the following conditions are met:
- **Name similarity**: substring match in either direction, case-insensitive.
- **Category match**: categories must be identical.
- **Duration proximity**: within ±10 minutes.
- **Price proximity**: within ±£2 (±200 pence).

### 2.6 Determinism
- No randomness.
- No fuzzy libraries.
- No external dependencies.
- Pure function.
- Fully testable.

### 2.7 Allowed Dependencies
- `Treatment` type from `/lib/types/treatment-types.ts`.
- No other imports.

### 2.8 Integration Rules
- The store (`treatment-store.ts`) must call this engine.
- The form must call the store.
- The modal must receive the result.
- No other feature may use this engine.

## 3. Consequences

### Positive
- Fully deterministic duplicate detection.
- No global utility expansion.
- No drift.
- Logic is isolated and testable.
- ADR-019 can be implemented cleanly.
- ADR-020 modal receives structured data.

### Negative
- Similarity logic is not globally reusable.
- Future features requiring similarity will need a new ADR.

## 4. Notes
If future features require cross-domain similarity logic, a future ADR (e.g., ADR-022) must:
- Approve a global similarity engine.
- Define its API.
- Define its location.
- Update STRUCTURE.md.
- Update AI-TRUTH-TABLE.md.

Until then, similarity logic is local to treatments only.

