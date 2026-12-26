Global Navigation & Branding (v2.5 — Governance‑Aligned, AI‑Safe Edition)
This document defines the only allowed navigation structures, palettes, and branding rules for The Nail Room at No4 (TNR).
It is a hard contract for all AI coders.
No navigation behaviour may change without an ADR.

Navigation must follow:

STRUCTURE.md  v2.4

CONTRIBUTING.md  v2.4

Master Alignment Protocol v2.3

Navigation.md

ADR 012–015

If any conflict exists, this document wins unless overridden by an ADR.

1. Navigation Environments
TNR operates in two navigation contexts with strict boundaries:

Code
TECHNICIAN NAVIGATION (App Sidebar)
CLIENT PORTAL NAVIGATION (Portal Header)
No additional navigation environments may be created.

1.1 Technician Navigation — App Sidebar
Location
Code
src/components/layout/app-sidebar.tsx
Rules (AI‑SAFE, NON‑NEGOTIABLE)
Must be a named export:
export function AppSidebar() { … }

Must use absolute imports (@/components/ui/button)

Must follow kebab-case filename rules

Must remain a client component

Must not be duplicated, renamed, or relocated without an ADR

Must not introduce new routes

Must not remove existing routes

Must not introduce new palettes

Must not bypass mode system

Branding
TNR Company Logo fixed at the top

Sidebar palette responds to Professional/Personal Mode

Always visible on desktop

Collapsible on iPad/mobile

Purpose
Primary navigation for the technician environment.
No other component may act as technician navigation.

1.2 Client Portal Navigation — Portal Header
Location
Code
src/features/portal/components/portal-header.tsx
Rules
Named export only

No sidebar allowed

Minimal top bar only

Must use absolute imports

Must follow portal palette rules

Must not introduce new navigation chrome

Must not expose technician‑only routes

Branding
Centered TNR Company Logo

Clean, minimal, client‑friendly layout

Purpose
Navigation for the client portal only.
Technician navigation must never appear here.

2. Technician Navigation Structure (App Router)
The sidebar must link to exactly the following routes:

Route	Page File	Purpose
/	app/page.tsx	Calendar (Week View)
/clients	app/clients/page.tsx	Client Management
/treatments	app/treatments/page.tsx	Treatment Catalog
/budget	app/budget/page.tsx	Revenue & Budgeting
/settings	app/settings/page.tsx	App Configuration
/settings/licensing	app/settings/licensing/page.tsx	Licensing & Activation
Rules
No additional routes may be added without ADR approval

No sidebar items may be removed without ADR approval

Sidebar must reflect the exact route structure above

Sidebar must not include portal routes

Sidebar must not include personal‑mode‑only routes

3. Palette & Mode Rules (Professional vs Personal)
Navigation must respond to the mode stored in:

Code
src/stores/app-store.ts
No other source of truth is allowed.

3.1 Professional Mode (Client‑Facing)
Palette
Rose / Beige / Neutral

Calendar Behaviour
Shows all appointments

Personal events masked as “PA”

No personal titles visible

Branding
Clean, salon‑professional

No personal details exposed

No month view

3.2 Personal Mode (Private Planning)
Palette
Emerald / Violet

Calendar Behaviour
Full detail for personal events

Month view enabled

Client appointments de‑emphasised

Month View interaction follows ADR 022:

Tapping a day in Month View opens a modal with a Personal / Professional choice; choosing Personal opens a personal event card in Personal Mode, choosing Professional switches to Week View (Professional Mode) and opens the booking card with the tapped date pre‑selected.

Branding
Internal‑use palette

Personal titles visible

4. Implementation Protocol (Governance‑Aligned)
These rules apply to all navigation components.

4.1 Export Rules
Named exports only

export default is banned

Applies to:

Sidebar

Portal Header

Navigation icons

Navigation helpers

4.2 Import Rules
Must use absolute imports:

Code
import { Button } from '@/components/ui/button'
Relative imports allowed only within the same folder

No cross‑feature relative imports

No barrel files except in components/ui/

4.3 File Size Rules
Max 300 lines

Extract logic at 280 lines

Sidebar logic must be extracted to:

Code
src/features/calendar/hooks/
if it grows too large

4.4 Time Display Rules
Any time displayed in:

Sidebar

Portal Header

Navigation badges

Calendar summaries

must use:

Code
@/lib/utils/date-format-utils.ts
UI must always show 12‑hour format (h:mm a).
Hardcoded time strings are forbidden.

5. Behavioural Constraints (AI‑SAFE)
Navigation must never:

bypass the mode system

introduce new routes

remove existing routes

introduce new palettes

expose personal titles in Professional Mode

use default exports

use relative imports across features

exceed file size limits

hardcode time formats

create new navigation components

modify the route structure

add new navigation chrome

alter the sidebar’s purpose

alter the portal header’s purpose

If navigation behaviour appears inconsistent with STRUCTURE.md  or Navigation.md:

STOP ALL DEVELOPMENT  
Enter Schema/Navigation Realignment Mode (Master Alignment Protocol v2.3).

6. Phones
On phones the sidebar is replaced by a bottom tab bar (ADR 027): Calendar, Bookings, Clients, Treatments, and More for Budget, Settings and Licence.
