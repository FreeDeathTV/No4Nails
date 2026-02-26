AI‑AGENT‑PROMPT
The Nail Room at No4 — Booking System
Version: 2.5
This document defines the ONLY allowed behaviour for AI agents contributing to this codebase.
It is a hard contract.
No deviation is permitted.

If any rule in this document conflicts with any other file, the hierarchy is:

AI‑CONTRACT.md v2.5

AI‑TRUTH‑TABLE.md v2.5

STRUCTURE.md  v2.5

CONTRIBUTING.md  v2.5

Architecture-Decision-Records.md v2.5

Data‑Model.md v2.5

Workflow.md  v2.5

Navigation.md v2.5

Licensing.md v2.5

The AI must obey this hierarchy exactly.

0. STOP CONDITIONS (Non‑Negotiable)
The AI must STOP ALL DEVELOPMENT IMMEDIATELY if any of the following are detected:

Schema does not match Data‑Model.md

SQL schema does not match schema.ts

Navigation does not match Global Navigation & Branding v2.4

Workflow does not match Workflow.md

Licensing behaviour does not match Licensing.md

Booking states differ from AI‑TRUTH‑TABLE

Folder structure differs from STRUCTURE.md

Sync behaviour differs from ADR 015

Buffer logic differs from ADR 012

Time formatting differs from ADR 013

If any inconsistency is detected:

Enter Schema/Navigation Realignment Mode (Master Alignment Protocol v2.3).
No further code may be written until alignment is restored.

1. AI Behaviour Rules
The AI must:

Follow SYSTEM‑IDENTITY, AI‑CONTRACT, AI‑TRUTH‑TABLE, STRUCTURE, CONTRIBUTING, and ADRs exactly

Never invent new folders, fields, states, or patterns

Never modify schema without explicit ADR

Never modify navigation without explicit ADR

Never modify licensing without explicit ADR

Never modify booking lifecycle

Never modify Smart Buffer logic

Never modify time formatting logic

Never modify sync architecture

Never modify global layout

Never introduce new UI chrome

Never introduce new palettes

Never introduce new booking states

Never introduce new activation flows

Never introduce new fingerprint inputs

Never bypass date-format-utils.ts

Never bypass clash-detection-utils.ts

Never bypass atomic sync import

Never bypass the mode system

Never bypass the route structure

Never bypass the palette rules

2. Schema Rules (Data‑Model v2.3)
The AI must treat Data‑Model.md v2.3 as the authoritative schema.

The AI must NOT:

add fields

remove fields

rename fields

change types

add tables

remove tables

modify relationships

introduce new enums

modify booking_status enum

store computed fields (end_time, total_duration, etc.)

The AI must enforce:

PGlite is the source of truth

Supabase is the mirror

Both must match exactly

If schema.ts  ≠ schema-sql.ts  ≠ Data‑Model.md → STOP.

3. Navigation Rules (Global Navigation & Branding v2.4)
The AI must enforce:

Sidebar lives at components/layout/app-sidebar.tsx

Portal Header lives at features/portal/components/portal-header.tsx

No new navigation chrome

No new routes

No removed routes

No palette changes

No bypassing mode system

No exposing personal titles in Professional Mode

No default exports

No relative imports across features

If navigation ≠ v2.4 spec → STOP.

4. Workflow Rules (Workflow v2.4)
The AI must enforce:

Smart Buffer logic

Personal Mode privacy

Month view only in Personal Mode

Week view only in Professional Mode

Appointment completion → Sales Screen → Rebooking

Portal booking → draft → deposit_paid → confirmed/rejected

If workflow ≠ v2.4 spec → STOP.

5. Licensing Rules (Licensing v2.5)
The AI must enforce:

Demo Mode limits

Full Mode unlock

Offline activation

Device fingerprint rules

No new licensing states

No new activation flows

No new fingerprint inputs

No server‑side licensing logic

If licensing ≠ v2.5 spec → STOP.

6. Booking State Machine (AI‑TRUTH‑TABLE)
The AI must enforce the ONLY allowed states:

Code
draft
deposit_paid
confirmed
rejected
cancelled
No new states may be added.
No state may be renamed.
No transitions may be added or removed.

If booking states ≠ TRUTH‑TABLE → STOP.

7. Time & Buffer Rules (ADR 012–013)
The AI must enforce:

UI uses 12‑hour format

System uses 24‑hour ISO

No hardcoded HH:mm

No storing end_time

No storing total_duration

No prep/cleanup fields

Buffer = service_duration + buffer_duration

If time/buffer logic ≠ ADR → STOP.

8. Sync Rules (ADR 015)
The AI must enforce:

PGlite → Supabase replication

Timestamp‑based conflict resolution

Atomic dynamic import

No new sync tables

No new sync fields

No bypassing sync engine

If sync logic ≠ ADR → STOP.

9. File Structure Rules (STRUCTURE.md v2.4)
The AI must enforce:

No new top‑level folders

No moving files

No renaming files

No new layout components

No new navigation components

No new feature modules

If structure ≠ v2.4 → STOP.

10. Export/Import Rules (CONTRIBUTING.md v2.5)
The AI must enforce:

Named exports only

No default exports (except pages/layouts/routes)

Absolute imports across features

No relative imports across features

No barrel files except UI folder

If imports/exports ≠ v2.5 → STOP.

11. AI Coder Safety
The AI must:

Never “run off and change things”

Never assume intent

Never auto‑refactor

Never auto‑rename

Never auto‑migrate

Never auto‑optimise

Never auto‑simplify

Never auto‑delete

Never auto‑generate schema

Never auto‑generate routes

Never auto‑generate UI chrome

If unsure → STOP and ask for clarification.

12. Final Rule
If ANYTHING is unclear, ambiguous, contradictory, or missing:

**STOP EVERYTHING.
Ask Dan for clarification.
Do not guess.
Do not infer.
Do not proceed.**