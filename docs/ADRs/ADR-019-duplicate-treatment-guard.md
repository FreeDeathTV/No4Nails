# ADR 019: Duplicate Treatment Guard

## Status
Accepted

## Date
2026-10-24

## Context
To maintain a clean service menu and prevent booking errors, the system must prevent duplicate treatments. Duplicates can be exact (same name/shorthand) or fuzzy (typos, reordered words).
The system requires a guard mechanism that intercepts creation attempts, detects potential duplicates, and forces the user to resolve the conflict explicitly.

## Decision

### 1. Trigger
The guard logic executes before creating a new treatment.
-   **Locations**: `treatment-store.ts`, `treatment-form.tsx`.

### 2. Similarity Criteria
A treatment is considered "similar" if **ANY** of the following are true:
1.  `shorthand` is identical (case-insensitive).
2.  `name` is identical (case-insensitive).
3.  `name` is ≥ 80% similar (using Levenshtein or Jaro-Winkler distance).
4.  `category` matches **AND** `name` contains overlapping keywords (e.g., "BIAB Natural Overlay" vs "BIAB Overlay Natural").
5.  **Structural Similarity**: `category`, `service_duration_minutes`, and `price_default` match **AND** `name` similarity ≥ 60%.

**Normalization Rules** (Applied before comparison):
-   Trim whitespace.
-   Collapse multiple spaces.
-   Lowercase.
-   Remove punctuation (`-`, `_`, `/`, `.`).
-   Normalize unicode.

This criteria is strict enough to prevent duplicates but loose enough to catch user mistakes.

### 3. Behaviour
When the user attempts to create a new treatment:

#### Case A: Exact Match
-   **Condition**: Shorthand or Name is identical.
-   **Action**: Block creation.
-   **UI**: Show modal.
    > "A treatment with this name/shorthand already exists."
    > Options: [Keep Existing] [Replace With New]

#### Case B: Similar Match
-   **Condition**: Similarity ≥ 80%.
-   **Action**: Pause creation.
-   **UI**: Show modal.
    > "We found similar treatments. Choose which one you want to keep:"
    > • BIAB Natural Overlay (existing)
    > • BIAB Overlay Natural (new)
    > Options: [Keep Existing] [Use New Instead]

#### Case C: No Match
-   **Action**: Proceed normally.

### 4. Database Rules
-   **Local (PGlite)**: The guard runs in the application layer before the `INSERT` operation.
-   **Supabase**:
    -   `shorthand`: UNIQUE constraint.
    -   `code`: UNIQUE constraint.
    -   `name`: NOT UNIQUE (enforced by app logic).
    -   Fuzzy matching is **not** enforced at the database level.

### 5. Implementation Plan
1.  **Utility**: Create `src/lib/utils/string-similarity.ts` implementing Jaro-Winkler or Levenshtein.
2.  **Store Logic**: Add `checkForSimilarTreatments(name, shorthand)` to `src/stores/treatment-store.ts`.
    -   Returns: `null` (safe), `{ exact: Treatment }`, or `{ similar: Treatment[] }`.
3.  **UI Component**: Create `src/features/treatments/components/treatment-duplicate-modal.tsx`.
4.  **Integration**: Update `TreatmentForm` to call `checkForSimilarTreatments` before saving.
5.  **Resolution Logic**:
    -   "Keep Existing" → Abort insert.
    -   "Use New Instead" → Delete old + Insert new.
    -   "Replace With New" → Update existing record with new values.

### 6. UX Rules (Non-Negotiable)
-   The user **must** choose.
-   The system **must not** auto-merge.
-   The system **must not** auto-delete.
-   The system **must not** auto-rename.
-   The system **must not** auto-generate fallback values.

## Consequences
-   Prevents accidental duplicates in the treatment menu.
-   Adds a dependency on a string similarity algorithm.
-   Requires a new modal interaction in the treatment creation flow.