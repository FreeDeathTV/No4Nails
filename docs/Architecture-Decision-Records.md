ARCHITECTURE DECISION RECORDS — The Nail Room at No4
ADR 001–ADR 022 (Governance‑Aligned v2.5)
All ADRs are Accepted unless otherwise noted.
All ADRs must be interpreted through the hierarchy defined in SYSTEM‑IDENTITY.md.

If any ADR conflicts with:

AI‑CONTRACT

AI‑TRUTH‑TABLE

STRUCTURE.md

CONTRIBUTING.md

Data‑Model.md

Workflow.md

Navigation & Branding

Licensing

…the above hierarchy wins.

ADR 001–ADR 011 — Historical Decisions (Maintained)
These ADRs remain unchanged and authoritative.

ADR 001 — PWA Strategy
TNR is a fully offline‑capable Progressive Web App with installable behaviour on iPad and desktop.

ADR 002 — PGlite Adoption
PGlite is the local source of truth, backed by IndexedDB.

ADR 003 — Clash Detection Engine
Clash detection uses computed end‑times and Smart Buffer logic.

ADR 004 — Demo Mode
Demo Mode limits clients to 15 and hides Personal Mode.

ADR 005 — Zustand for State Management
Zustand is the global state layer; no Redux, no Context API.

ADR 006 — Theming System
Two palettes: Professional (rose/beige) and Personal (emerald/violet).

ADR 007 — Technician vs Client Modes
Mode is determined by calendar view (Week = Professional, Month = Personal).

ADR 008 — Calendar Architecture
Calendar is the home screen; all flows originate from it.

ADR 009 — Client Portal
Portal is cloud‑only and reads from Supabase mirror.

ADR 010 — Stripe Integration
Deposits required for client‑initiated bookings.

ADR 011 — Pending Confirmation Flow
Client bookings enter draft → deposit_paid → confirmed/rejected.

All remain valid and aligned with governance v2.4.

ADR 012 — Transition to Smart Buffer Logic
Status: Accepted
Date: 2026‑02

Context
Old prep/cleanup fields caused drift and rigidity.

Decision
Remove prep_duration and cleanup_duration.

Add buffer_duration_minutes to appointments.

Introduce Global Default Buffer (15m).

Total block = service_duration + buffer_duration.

Allow per‑appointment overrides.

Consequences
Flexible scheduling

Cleaner schema

Centralised logic required

Mitigation
All calculations must use shared utilities in:

Code
features/bookings/utils/
ADR 013 — 12‑Hour UI Display vs 24‑Hour Logic
Status: Accepted
Date: 2026‑02

Context
Salon UX requires 12‑hour display; system requires 24‑hour precision.

Decision
Persist timestamps in 24‑hour ISO.

Render UI using h:mm a via date-format-utils.ts.

Convert 12‑hour input to 24‑hour before persistence.

Consequences
Consistent UX

Risk of bypassing formatting

Mitigation
CONTRIBUTING.md enforces mandatory use of date-format-utils.ts.

ADR 014 — PGlite Persistence via OPFS (Conceptual)
Status: Accepted
Date: 2026‑01

Context
Local‑first persistence required.

Decision
OPFS chosen conceptually for durability.

Consequences
High performance, but incompatible with Safari Private Mode.

Mitigation
Warn user if OPFS unavailable.

ADR 014.1 — Practical Implementation: IndexedDB (idb://)
Status: Accepted
Date: 2026‑02

Context
OPFS requires COOP/COEP → incompatible with Next.js dev mode.

Decision
Use IndexedDB (idb://) as actual persistence backend.

Consequences
Fully compatible

Matches PGlite

Works across browsers

Alignment Notes
Matches STRUCTURE.md, Data‑Model.md, Workflow.md, README.md..

ADR 015 — Supabase as Cloud Sync Layer (Local‑First, Non‑Authoritative)
Status: Accepted
Date: 2026‑02

Context
Supabase required for portal + multi‑device continuity.

Decision
PGlite is authoritative  
Supabase is a replication target.

Sync direction is conditional

cloud > local → download

local > cloud → upload

equal → no action

Uploads must use atomic dynamic import  
Required to avoid stale references.

Supabase schema must mirror local schema exactly  
Allowed tables:

Code
appointments
clients
treatments
colours
payments
appointment_colours
appointment_notes
client_notes
appointment_treatments
settings
db_version
sync_state
Supabase must not perform business logic  
No triggers, no stored procedures.

Portal reads from Supabase only  
Portal is cloud‑only.

Sync must be deterministic  
No merges, no heuristics.

Supabase must not introduce new states or fields  
Must follow TRUTH‑TABLE + Data‑Model.

Consequences
Reliable portal

Deterministic sync

Local‑first preserved

ADR 018 — Personal Mode Month View
Status: Accepted
Date: 2026‑10‑24

Context
Defines a dedicated Month View bound to Personal Mode for long‑range personal planning, with client appointments de‑emphasised.

Decision
Introduces src/features/calendar/components/month-view.tsx and couples Month View strictly to Personal Mode.

ADR 019 — Duplicate Treatment Guard
Status: Accepted
Date: 2026‑10‑24

Context
Prevents duplicate or confusingly similar treatments in the catalog.

Decision
Adds a duplicate‑detection guard in the treatments feature and a modal flow requiring explicit user choices for conflicts.

ADR 020 — Feature‑Local Modal Primitive
Status: Accepted
Date: 2026‑02‑13

Context
ADR‑019 needs a modal without introducing new global UI primitives.

Decision
Creates a treatments‑local modal component for duplicate resolution, forbidden from becoming a global UI primitive.

ADR 021 — Treatment Similarity Engine (Local)
Status: Accepted
Date: 2026‑02‑13

Context
ADR‑019 requires deterministic detection of exact and similar treatments.

Decision
Introduces a local similarity engine under src/features/treatments/utils/ to power the duplicate guard and modal.

ADR 022 — Personal Events v2 — Month View Interaction & Untimed/All‑Day Events
Status: Accepted
Date: 2026‑02‑14

Context
Month View previously inherited Week View behaviour and forced professional booking flows, preventing real personal planning.

Decision
Defines Month View as a personal planner with a day‑tap modal offering Personal vs Professional, three personal event types (timed, untimed note, all‑day), an is_all_day field on appointments, non‑blocking untimed/all‑day personal events, and updated clash‑detection and navigation rules.

ADR 016 — Canonical Schema Realignment (PGlite + Supabase)
Status: Accepted
Date: 2026‑02‑09

Context
Schema drift occurred:

Code schema ≠ documented schema

Supabase schema ≠ local schema

Legacy fields persisted

Real features were undocumented

Harmful fields broke Smart Buffer + sync determinism

Decision
Data‑Model.md v2.3 is the canonical schema  
All schema definitions must match it exactly.

Real features preserved

treatments.shorthand

treatments.category

treatments.colour_ids

colours.hex_value

appointment_notes.tag

client_notes.tag

client_notes.updated_at

client_notes.appointment_id

Multi‑treatment tables

Colour usage tables

Harmful drift removed

appointments.status (wrong enum)

appointments.end_time

appointments.service_duration_minutes

appointments.total_duration_minutes

ADR 07 — Introduce Stable Treatment Code Identifier
Status: Accepted
Date: 2026‑02

Context
The treatments table previously lacked a stable, unique identifier that persisted across seed runs, user edits, backups, and sync cycles. Seeded treatments were duplicated, user edits could be overwritten or conflicted by later seeds, and sync could not deterministically match treatments between local PGlite and Supabase.

Decision
Introduce a permanent treatments.code field as the canonical identifier:

- code is TEXT NOT NULL at the logical schema layer and UNIQUE across all treatments.

- code is TEXT NOT NULL at the logical schema layer and UNIQUE across all treatments.
- code is assigned at creation and must never change.
- code is used by seeds, sync, and domain logic as the conflict target for upserts.
- seed-treatments.ts provides a code for every seed and uses .onConflictDoNothing({ target: treatments.code }).
- treatments-store and related features treat code as the stable identity for treatments.

Consequences
Seeds become idempotent and safe to run repeatedly. User edits permanently override seed defaults. Duplicate treatments are eliminated. Sync can reliably match treatments between local and cloud using treatments.code. Future features (e.g. packages, pricing tiers, colour palettes) can reference treatments by a stable code instead of mutable fields.

ADR 08 — Introduce Stable Treatment Code Identifier (Non-Mutable, Contract-Driven)
Status: Accepted
Date: 2026‑02

Context
The treatments domain requires a stable identifier, but previous approaches risked mutating user data during migrations (for example, deduplicating codes or rewriting values). ADR 08 strengthens the contract for treatments.code by forbidding any migration from rewriting or “fixing” existing user data.

Decision
Introduce treatments.code as a write-once, canonical identifier:

- code is TEXT NOT NULL and UNIQUE across all treatments.
- code is assigned at creation and must never change.
- migrations must not rewrite existing code values or other user data.
- migrations must validate shorthand; they fail if shorthand is missing or duplicated.
- seeds must insert by code and must not overwrite user changes or recreate deleted seeds on non-empty databases.

Consequences
Migrations become deterministic and fail fast on invalid data instead of silently mutating it. Operators must resolve data issues (such as missing or duplicate shorthand) manually before re-running migrations. Seeds remain idempotent while respecting user intent, and sync can reliably use treatments.code as the canonical key between local PGlite and Supabase.

appointments.total_price

ADR 017 — Introduce Stable Treatment Code Identifier
Status: Accepted
Date: 2026‑02

Context
The treatments table previously lacked a stable, unique identifier that persisted across seed runs, user edits, backups, and sync cycles. Seeded treatments were duplicated, user edits could be overwritten or conflicted by later seeds, and sync could not deterministically match treatments between local PGlite and Supabase.

Decision
Introduce a permanent treatments.code field as the canonical identifier:

- code is TEXT NOT NULL at the logical schema layer and UNIQUE across all treatments.
- code is assigned at creation and must never change.
- code is used by seeds, sync, and domain logic as the conflict target for upserts.
- seed-treatments.ts provides a code for every seed and uses .onConflictDoNothing({ target: treatments.code }).
- treatments-store and related features treat code as the stable identity for treatments.

Consequences
Seeds become idempotent and safe to run repeatedly. User edits permanently override seed defaults. Duplicate treatments are eliminated. Sync can reliably match treatments between local and cloud using treatments.code. Future features (e.g. packages, pricing tiers, colour palettes) can reference treatments by a stable code instead of mutable fields.

appointments.total_price

appointments.colour_id

Supabase must mirror canonical schema  
No Supabase‑only fields allowed.

Schema Realignment Protocol is mandatory  
If schema.ts ≠ schema-sql.ts ≠ Data‑Model.md → STOP.

Consequences
Schema, docs, and runtime aligned

Smart Buffer protected

Sync determinism restored

Real features documented

Legacy drift removed

Migration Strategy
Backup local + cloud

Update schema.ts + schema-sql.ts

Apply Supabase migrations

Migrate legacy colour_id → appointment_colours

Verify alignment

Governance Rules
No schema changes without ADR

No direct edits to schema.ts without updating Data‑Model.md

No Supabase console edits

Any schema change must update:

Data‑Model.md

schema.ts

schema-sql.ts

Supabase

ADRs

Unapproved schema changes = reject.

ADR 025 — Project Salvage Architecture - Database & Performance Overhaul
Status: Proposed
Date: 2026-03-16

Context
The booking system architecture has critical issues that threaten its viability:

1. **Missing Sync Implementation**
   - Sync system references `src/lib/supabase/sync.ts` but file doesn't exist
   - Sync functionality completely broken
   - Cloud synchronization impossible

2. **Database Architecture Issues**
   - Dual database system (PGlite + Supabase) with complex, unimplemented sync
   - No proper indexes on frequently queried columns
   - Performance will degrade severely with moderate data volumes
   - Missing foreign key constraints causing data integrity issues

3. **Performance Bottlenecks**
   - No indexes on critical columns (client_id, appointment start_time)
   - Complex sync overhead without proper implementation
   - Application will become unusable with 1000+ records

4. **Schema Drift**
   - Sync tables exist in schema but aren't implemented
   - Missing foreign key constraints
   - Data integrity issues and potential for orphaned records

Decision
Implement comprehensive architectural overhaul:

1. **Simplify Database Strategy**
   - Use Supabase as primary database with local caching
   - Implement proper offline-first patterns with service workers
   - Remove complex dual-database sync logic
   - Use established sync patterns (CRDTs or operational transforms)

2. **Fix Performance Issues**
   - Add comprehensive database indexes on critical columns
   - Implement query optimization and pagination
   - Optimize calendar view queries
   - Add lazy loading for client history

3. **Implement Proper Sync**
   - Create missing sync implementation in `src/lib/supabase/sync.ts`
   - Use established sync patterns with conflict resolution
   - Add proper error handling and retry logic
   - Implement data validation with checksums

4. **Data Model Improvements**
   - Add missing foreign key constraints
   - Implement proper data validation
   - Add audit trails for critical operations
   - Fix schema drift issues

5. **Performance Monitoring**
   - Add query performance tracking
   - Implement sync operation timing
   - Add memory usage monitoring
   - Create error tracking and reporting

Consequences

- ✅ 10-100x performance improvement for common operations
- ✅ Scalability to 100,000+ records
- ✅ Reliable sync functionality
- ✅ Data integrity protection
- ✅ Easier maintenance and debugging
- ⚠️ Requires significant refactoring
- ⚠️ Potential downtime during migration
- ⚠️ Need to backup and migrate existing data
- ⚠️ Learning curve for new sync patterns

Risks

1. **Data Loss During Migration** - Mitigation: Full backup before any changes
2. **Performance Regression** - Mitigation: Comprehensive testing before deployment
3. **Sync Conflicts** - Mitigation: Proper conflict resolution implementation
4. **Breaking Changes** - Mitigation: Maintain API compatibility

Implementation Plan

- **Week 1**: Database optimization and indexing
- **Week 2**: Sync implementation and testing
- **Week 3**: Data model fixes and validation
- **Week 4**: Performance monitoring and optimization
- **Week 5**: Testing, documentation, and deployment

Success Criteria

1. **Performance**: Calendar view loads in <1 second with 10,000 records
2. **Reliability**: 99.9% sync success rate
3. **Scalability**: Support 100,000+ records without performance degradation
4. **Maintainability**: Clear separation of concerns and comprehensive error handling
