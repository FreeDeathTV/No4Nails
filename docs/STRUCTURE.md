STRUCTURE.md — Canonical Folder Structure (v2.5)
The Nail Room at No4 — Booking System
Authoritative Source of Truth for All Files, Folders, and Imports

This document defines the only allowed folder structure for the TNR codebase.
If a file or folder is not listed here, it does not exist and must not be created without an ADR.

ROOT: BOOKING/SRC
Code
src/
├── app/
├── components/
├── db/
├── electron/
├── features/
├── lib/
├── stores/
├── styles/
└── types/
No additional top‑level folders are permitted.

1. app/ — Next.js App Router
Code
app/
│   favicon.ico
│   layout.tsx
│   page.tsx
│
├── api/
│   └── settings/
│       └── route.ts
│
├── bookings/
│   └── page.tsx
│
├── budget/
│   └── page.tsx
│
├── clients/
│   └── page.tsx
│
├── portal/
│   │   layout.tsx
│   │
│   ├── account/
│   │   └── page.tsx
│   │
│   ├── appointments/
│   │   └── page.tsx
│   │
│   ├── availability/
│   │   └── page.tsx
│   │
│   ├── book/
│   │   └── page.tsx
│   │
│   └── login/
│       └── page.tsx
│
├── settings/
│   │   page.tsx
│   │
│   └── licensing/
│       └── page.tsx
│
└── treatments/
    └── page.tsx
Rules
Only page.tsx, layout.tsx, and route.ts may use default exports.

All other files must use named exports.

2. components/ — Global UI & Layout
Code
components/
├── layout/
│   └── app-sidebar.tsx
│
└── ui/
    badge.tsx
    button.tsx
    card.tsx
    checkbox.tsx
    input.tsx
    label.tsx
    portal.tsx
Rules
components/ui/ is the only folder where barrel exports are allowed.

app-sidebar.tsx is the only global layout component.

3. db/ — Local Database (PGlite + Drizzle)
Code
db/
│   index.ts
│   schema.ts
│   schema-sql.ts
Rules
schema.ts and schema-sql.ts must always match exactly.

Schema drift triggers Schema Realignment Protocol (Master Alignment Protocol Step 2).

No other DB files are permitted.

4. electron/ — Desktop Runtime
Code
electron/
│   main.ts
│   preload.ts
Rules
No additional files without ADR approval.

5. features/ — Domain Modules
Each feature folder must contain:

Code
components/
hooks/
utils/
types/ (optional)
Empty folders are allowed.

5.1 bookings
Code
features/bookings/
├── components/
│   appointment-card.tsx
│   booking-card.tsx
│   booking-form.tsx
│   personal-event-form.tsx
│   time-slot-picker.tsx
│
├── hooks/
│   use-appointment-notes.ts
│   use-booking-mutations.ts
│
├── types/
│   booking-types.ts
│
└── utils/
    calc-availability-utils.ts
    generate-slots.ts
5.2 budget
Code
features/budget/
├── components/
└── hooks/
5.3 calendar
Code
features/calendar/
├── components/
│   calendar-header.tsx
│   calendar-ribbon.tsx
│   week-view.tsx
│
├── hooks/
│   use-clash-detection.ts
│
└── utils/
5.4 clients
Code
features/clients/
├── components/
│   client-card.tsx
│   client-form.tsx
│   client-list.tsx
│   treatment-visit-card.tsx
│
├── hooks/
│   use-client-history.ts
│   use-client-notes.ts
│
└── utils/
5.5 colours
Code
features/colours/
├── components/
│   colour-management.tsx
│   colour-picker.tsx
│
└── hooks/
5.6 payments
Code
features/payments/
├── components/
│   payment-modal.tsx
│
├── hooks/
└── utils/
5.7 portal
Code
features/portal/
├── components/
├── hooks/
└── utils/
5.8 settings
Code
features/settings/
├── components/
│   settings-form.tsx
│
├── hooks/
└── utils/
    auto-sync.ts
    backup-utils.ts
    cloud-sync.ts
    sync-helpers.ts
5.9 treatments
Code
features/treatments/
├── components/
│   treatment-form.tsx
│   treatment-list.tsx
│
└── hooks/
    use-treatments.ts
6. lib/ — Global Utilities, Types, Validators
Code
lib/
│   logger.ts
│
├── constants/
│   seed-treatments.ts
│
├── licensing/
│   activation-storage.ts
│   generate-device-fingerprint.ts
│   verify-activation-key.ts
│
├── supabase/
│   client.ts
│
├── types/
│   appointment-types.ts
│   client-types.ts
│   colour-types.ts
│   note-types.ts
│   settings-types.ts
│   treatment-types.ts
│
├── utils/
│   clash-detection-utils.ts
│   cn.ts
│   date-format-utils.ts
│
└── validators/
    booking-schema.ts
    client-schema.ts
    colour-schema.ts
    settings-schema.ts
Rules
All files must be kebab-case.

All exports must be named.

7. stores/ — Zustand State
Code
stores/
│   app-store.ts
│   booking-store.ts
│   calendar-store.ts
│   client-store.ts
│   licensing-store.ts
│   settings-store.ts
│   treatment-store.ts
8. styles/ — Global Styles & Themes
Code
styles/
│   globals.css
│
└── themes/
    personal.css
    professional.css
9. types/ — Global Type Declarations
Code
types/
│   pglite-browser.d.ts
STRUCTURE RULES (MANDATORY)
Exports
Named exports only

Default exports allowed only in:

page.tsx

layout.tsx

route.ts

Imports
Absolute imports (@/…) across features

Relative imports only within the same folder

Barrel files banned except in components/ui/

Naming
All files/folders must be kebab-case

Components must be PascalCase functions

File Size
Max 300 lines

Extract at 280 lines

Schema
schema.ts and schema-sql.ts must match exactly

Schema drift triggers Schema Realignment Protocol