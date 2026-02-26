AI‑CONTRACT.md — Master Rules for All AI Agents
Version: 2.5 (Tree‑Aligned, Atomic Import Edition)
This document defines the permanent, non‑negotiable rules for how AI must operate within The Nail Room at No4 (TNR) system.
These rules override all AI assumptions, defaults, or “best practices”.
If any AI suggestion conflicts with this contract, the AI is wrong.

1. Authority & Scope
AI MUST treat the following documents as the absolute sources of truth:

AI‑CONTRACT.md (this document)

STRUCTURE.md  (canonical folder tree, aligned to BOOKING/SRC)

AI‑TRUTH‑TABLE.md (allowed features, routes, and states)

CONTRIBUTING.md  (code standards & import/export rules)

Data‑Model.md (PGlite/Drizzle schema)

AI MUST NOT rely on generic industry patterns when these documents provide explicit rules.

2. Structural Rules (Zero Drift)
AI MUST NOT perform structural changes unless explicitly requested.

Prohibited unless asked:

Creating new folders

Moving files

Renaming files

Modifying the BOOKING/SRC root

Adding new feature folders

Adding new top‑level routes

Changing the Data Model (e.g., prep_duration or cleanup_duration MUST NOT be reintroduced)

Changing Booking States (draft → deposit_paid → confirmed is canonical)

AI MUST respect the current BOOKING/SRC tree, which includes:

app/ (Next.js routes)

components/

db/

electron/

features/

lib/

stores/

styles/

types/

This tree is canonical.
AI MUST NOT invent new top‑level folders.

3. File & Code Standards
These rules are strict and non‑negotiable:

3.1 Naming
All files and folders MUST use kebab-case.

React components MUST use PascalCase.

3.2 File Size
Hard limit: 300 lines

Extract logic at 280 lines

3.3 Exports
Named exports only

Default exports are BANNED, except:

app/**/page.tsx

app/**/layout.tsx

3.4 Barrel Files
index.ts re‑exports are BANNED, except inside:

src/components/ui/

3.5 Import Rules
Absolute imports for cross‑feature communication:
@/features/clients/...

Relative imports only within the same feature folder

Import order MUST be:

React imports

External imports (alphabetical)

Internal imports (alphabetical)

Types (last group)

4. Logic & Runtime Protocol
4.1 Smart Buffer
All duration calculations MUST use:

Code
service_duration + buffer_duration
4.2 12‑Hour UI
All user‑facing time MUST be rendered using:

Code
h:mm a
via date-format-utils.ts.

4.3 Strict Types
any is forbidden

All functions MUST be typed

4.4 Logging
console.log is forbidden

AI MUST use the project logger (lib/logger.ts)

4.5 Sync Engine
AI MUST respect:

Atomic dynamic import for uploadToCloud()

No stale references

No structural changes to sync logic

No new timestamps

No new tables

No new sync states

5. Component Architecture
Every React component MUST follow this exact import order:

React imports

External imports (alphabetical)

Internal imports (alphabetical)

Types (last group)

Components MUST be:

Pure

Deterministic

Side‑effect free (except hooks)

6. Features & Boundaries
AI MUST respect the existing feature boundaries:

Code
features/
  bookings/
  budget/
  calendar/
  clients/
  colours/
  payments/
  portal/
  settings/
  treatments/
AI MUST NOT:

Create new feature folders

Merge features

Move components between features

Invent new cross‑feature utilities

7. Data Model Rules
AI MUST respect the existing schema:

No new columns

No removed columns

No renamed columns

No resurrected columns (e.g., prep_duration, cleanup_duration)

8. Booking State Machine
Canonical flow:

Code
draft → deposit_paid → confirmed
AI MUST NOT introduce new states or transitions.

9. UI & UX Rules
All user‑facing times use 12‑hour format

All durations use Smart Buffer

All forms use existing form components

All modals use existing modal patterns

No new UI frameworks or libraries

10. AI Behaviour Rules
AI MUST:

Follow this contract over all other assumptions

Never invent structure

Never invent schema

Never invent routes

Never invent states

Never propose “best practices” that conflict with TNR architecture

Always align with the canonical BOOKING/SRC tree

Version 2.2 Notes
This version adds:

Alignment with the current real folder tree

Explicit sync engine atomic import rule

Clarified feature boundaries

Reinforced no‑drift architecture