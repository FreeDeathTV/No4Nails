Contributing to The Nail Room at No4 (TNR)
Version: 2.5 — Governance‑Aligned, Sync‑Safe, AI‑Safe, Drift‑Protected
This codebase must remain clean, consistent, deterministic, and handover‑ready.
These rules are non‑negotiable and enforce architectural, UI, and data‑model stability.

If any rule in this document conflicts with any other file, the hierarchy is:

AI‑CONTRACT.md

AI‑TRUTH‑TABLE.md v2.5

STRUCTURE.md  v2.5

CONTRIBUTING.md  v2.5

ADRs

Data‑Model.md v2.3

Workflow.md  v2.4

Navigation.md  v2.4

Licensing.md  v2.5

1. File & Folder Naming (Zero Tolerance)
Item	Rule	Example	Violation
All files/folders	kebab-case	client-card.tsx	ClientCard.tsx ❌
React components	Named exports, PascalCase	export function ClientCard()	export default ❌
Hooks	use-hook-name.ts	use-rebooking.ts	useRebooking.ts ❌
Utils	purpose-utils.ts	date-format-utils.ts	dateUtils.ts ❌
Types	entity-types.ts	client-types.ts	clientTypes.ts ❌
Stores	domain-store.ts	client-store.ts	clientStore.ts ❌
Validators	entity-schema.ts	booking-schema.ts	bookingSchema.ts ❌
Tests	file-name.test.tsx	client-card.test.tsx	ClientCard.test.tsx ❌
No exceptions.  
Violations = reject the change.

2. File Size Limits
Maximum 300 lines per file

Begin splitting at 250 lines

Extract at 280 lines into:

hooks/

utils/

types/

or a new file inside the same feature module only

Cross‑feature extraction is forbidden unless approved via ADR.

3. Import & Export Rules
Imports (Strict)
Allowed
Absolute imports across features:

Code
import { ClientCard } from '@/features/clients/components/client-card'
import { db } from '@/db'
Forbidden
Relative imports crossing feature boundaries:

Code
import { ClientCard } from '../../../clients/components/client-card'   ❌
Barrel files
Banned except inside:

Code
src/components/ui/
Exports
Named exports only

export default is banned except for:

page.tsx

layout.tsx

route.ts

4. Folder Structure Rules
The canonical structure is defined in STRUCTURE.md  v2.4.
All contributions must follow it exactly.

Allowed top‑level folders inside /src:
Code
app/
components/
db/
features/
lib/
stores/
styles/
types/
electron/
Global layout components
Only the following exist:

Code
components/layout/app-sidebar.tsx
There is no header and no bottom tab bar.
Do not create them unless approved via ADR.

components/ui/
This is the only folder where barrel exports are allowed.

5. Feature Module Rules
Each feature folder MUST contain:

Code
components/
hooks/
utils/
Empty folders are allowed.

Cross‑feature imports must be absolute.

No feature may import from another feature’s components/ folder unless explicitly allowed in STRUCTURE.md..

6. Smart Buffer & Time Display Standards
These rules are mandatory (ADR 012 + ADR 013).

Buffer Logic
Never use prep_duration or cleanup_duration

Use buffer_duration_minutes from the appointment record

If null → use Global Default Buffer (15m)

Total Block = service_duration + buffer_duration

Time Formatting
All UI must use:

Code
@/lib/utils/date-format-utils.ts
UI: 12‑hour format (h:mm a)

System: 24‑hour / ISO timestamps

Hardcoding HH:mm in UI = reject the change

7. Global Layout Rules
app/layout.tsx is a client component because it:

Seeds IndexedDB‑backed PGlite

Hydrates Zustand stores

Renders interactive chrome

Imports client components

Do not convert it to a server component.

8. Supabase Sync Rules (ADR 015)
All contributions must respect the cloud sync architecture:

PGlite is the source of truth

Supabase is a replication target

Sync direction is timestamp‑based

Uploads must use atomic dynamic import

Supabase schema must mirror local schema exactly

No new tables, fields, or states may be added

Portal reads from Supabase, not local DB

Sync must be lossless and deterministic

Any change that breaks sync determinism = reject.

9. Documentation Update Triggers
Any change to:

Data model

Routes

Booking flows

Buffer logic

Time formatting

Folder structure

Sync logic

Portal behaviour

Navigation

Licensing

Booking state machine

…requires immediate updates to:

Data‑Model.md

Navigation.md

Workflow.md

STRUCTURE.md

ADRs

Missing documentation updates = reject.

10. Drift Prevention Rules
Changes are rejected if they contain:

Naming violations

Import violations

Unapproved folder creation

Hardcoded 24h strings in UI

Any reference to prep_duration or cleanup_duration

Time formatting not using date-format-utils.ts

Logic duplicated across features

UI elements not defined in STRUCTURE.md

Schema drift between local and Supabase

Sync logic bypassing atomic import

New booking states, colours, or routes

New palettes or palette variants

New navigation chrome

New licensing states

New activation flows

New fingerprint inputs

11. AI Agent Governance
AI agents must:

Follow SYSTEM‑IDENTITY, AI‑CONTRACT, AI‑TRUTH‑TABLE, STRUCTURE, and ADRs exactly

Never invent new folders, states, fields, or patterns

Never introduce default exports

Never introduce barrel files (except UI folder)

Never bypass date-format-utils.ts or clash-detection-utils.ts

Never modify global layout without ADR approval

Never modify sync architecture without ADR approval

Never modify navigation structure without ADR approval

Never modify licensing behaviour without ADR approval

Enter Schema/Navigation Realignment Mode if inconsistencies are detected