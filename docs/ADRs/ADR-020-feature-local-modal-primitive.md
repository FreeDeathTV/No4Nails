# ADR 020: Feature-Local Modal Primitive for Treatment Duplicate Resolution

## Status
Accepted

## Date
2026-02-13

## Author
Daniel

## Context
ADR-019 (Duplicate Treatment Guard)

## 1. Problem
ADR-019 requires a modal UI element to present duplicate-treatment conflicts to the user.

However:
- `STRUCTURE.md` defines the only allowed global UI primitives.
- `/components/ui/` contains no modal, dialog, sheet, or alert-dialog.
- No ADR authorises adding new UI primitives.
- Installing ShadCN components or adding new global UI files would constitute UI drift.

Therefore, ADR-019 cannot be implemented using any existing global UI component.
A modal is required, but no global modal primitive exists.

## 2. Decision
A feature-local modal component will be created inside the treatments feature only, with the following constraints:

### 2.1 Location
`src/features/treatments/components/treatment-duplicate-modal.tsx`

### 2.2 Scope
This modal is local to the treatments feature.
- It is not a global UI primitive.
- It must not be imported outside the treatments feature.
- It must not be added to `/components/ui/`.

### 2.3 Purpose
This modal exists solely to support ADR-019:
- Display duplicate or similar treatments
- Allow the user to choose:
  - Keep existing
  - Use new instead
  - Replace existing

### 2.4 Implementation Rules
- Must be a named export.
- Must use absolute imports for shared UI primitives (button, etc.).
- Must not introduce new global UI primitives.
- Must not modify `/components/ui/`.
- Must not create new folders outside the treatments feature.
- Must not exceed 300 lines.
- Must not use default exports.

### 2.5 Allowed UI Dependencies
The modal may use:
- `button.tsx`
- `card.tsx`
- `portal.tsx`

These already exist in `/components/ui/` and do not expand the design system.

### 2.6 Modal Type
A custom lightweight modal will be implemented using:
- Portal (existing)
- A custom overlay div
- A custom modal container div

No external libraries.
No new primitives.
No ShadCN installs.

## 3. Consequences

### 3.1 Positive
- Zero drift.
- No new global UI primitives.
- No changes to `STRUCTURE.md`.
- No changes to `/components/ui/`.
- ADR-019 can be implemented safely.
- Fully contained within the treatments feature.

### 3.2 Negative
- Modal is not reusable outside treatments.
- If future features require modals, a new ADR will be needed.

## 4. Notes
If a global modal primitive is ever required across multiple features, a future ADR (e.g., ADR-021) must:
1. Approve the primitive
2. Define its API
3. Add it to `/components/ui/`
4. Update `STRUCTURE.md`
5. Update `AI-TRUTH-TABLE.md`

Until then, feature-local modals are the only allowed modals.