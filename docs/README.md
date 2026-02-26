T N R — The Nail Room at No4
Booking System v2.4
Local‑first, offline‑capable salon management for a single nail technician

──────── ♥ ────────

The Nail Room at No4 Booking System is a local‑first, offline‑capable, iPad‑optimised scheduling and client‑management platform.
It replaces paper diaries, scattered notes, and unreliable cloud apps with a fast, visual, deterministic workflow designed for a single nail technician.

All data stays on‑device using PGlite (Postgres WASM) stored in IndexedDB (idb://) per ADR 014.1.

1. Purpose
The system is designed to:

Manage appointments using Smart Buffer scheduling

Track client history, notes, allergies, and colour usage

Provide a clean Professional vs Personal workflow

Offer a secure Client Portal for availability and deposits

Work fully offline on iPad and desktop

Maintain strict consistency and zero drift across the codebase

Mirror data to Supabase for portal access (ADR 015)

2. Governance Documents (Order of Priority)
AI‑CONTRACT.md

AI‑TRUTH‑TABLE.md

STRUCTURE.md

CONTRIBUTING.md

ADRs/

Data‑Model.md

Workflow.md

Navigation.md

Licensing.md

AI‑AGENT‑PROMPT.md

These documents define the architecture, rules, and behaviour of the entire system.
If a conflict exists, the order above determines the winner.

3. Core Features
Professional vs Personal Modes
A strict, mode‑aware UI:

Professional Mode
Rose/Beige palette

Personal events masked as “PA”

Week view only

Client‑facing palette and behaviour

Personal Mode
Emerald/Violet palette

Full personal event details

Month view enabled

Private planning environment

Mode is controlled by app-store.ts.

Smart Buffer Scheduling (ADR 012)
Treatments no longer store prep/cleanup durations

Appointments store buffer_duration_minutes

Default buffer = 15 minutes

Technician can override per appointment

Client Portal always uses the default buffer

Clash detection uses service_duration + buffer_duration

Clash Detection
Real‑time overlap prevention using:

start_time

computed end time

Smart Buffer logic

personal events included

shared utilities in clash-detection-utils.ts

12‑Hour Display Standard (ADR 013)
All UI uses 12‑hour format (h:mm a)

All persistence uses 24‑hour ISO timestamps

All formatting must go through:

Code
@/lib/utils/date-format-utils.ts
Hardcoded time strings are forbidden.

Client Profiles
Visit history

Notes, allergies, preferences

Preferred rebooking interval

Colour history

Portal access toggle

Secure passcode login

Client Portal
A secure, simplified client‑facing interface:

Passcode + one‑time token login

Availability view with anonymous blocks

Client‑created bookings

Stripe deposit flow

Pending confirmation state

Appointment list

Always uses Professional palette

Reads from Supabase mirror (ADR 015)

Offline‑First Architecture
PGlite (Postgres WASM)

IndexedDB persistence (idb://)

Works without internet

Stripe test mode requires network only for deposit

Sync engine mirrors to Supabase when online

4. Tech Stack (2026)
Frontend: React 19, Next.js  15+ (App Router), TypeScript

Styling: Tailwind CSS 4, shadcn/ui

State: Zustand + Immer

Database: PGlite + Drizzle ORM

Persistence: IndexedDB (idb://)

PWA: Service Worker for offline caching

Validation: Zod

Cloud Mirror: Supabase (non‑authoritative, ADR 015)

5. Getting Started
Prerequisites
Node.js  ≥ 20

pnpm ≥ 9

Browser with IndexedDB + WASM support (Chrome, Edge, Safari iPadOS 16+)

Bootstrap
Code
git clone <repository-url>
cd nails-at-no4
pnpm install
pnpm dev
Open:

Code
http://localhost:3000
You should see the Calendar Week View with seeded demo data.

Verify Setup
Calendar loads instantly

Sidebar visible

Appointments show initials + treatment shorthand

Personal events show “PA” in Professional Mode

Offline test: disconnect Wi‑Fi → app still works

6. Client Portal Flow (Developer Overview)
Create a client

Enable portal access

Generate login token

Client sets passcode

Client views availability

Client selects slot → draft

Client pays deposit → deposit_paid

Technician sees Pending Confirmation (amber)

Technician confirms or rejects

7. Booking Statuses (AI‑TRUTH‑TABLE)
Status	Meaning	Technician View	Client View
draft	Slot selected, no payment	Grey/temporary	Hidden
deposit_paid	Deposit successful	Amber (Pending)	Awaiting Confirmation
confirmed	Approved by tech	Indigo/Violet	Confirmed
rejected	Declined by tech	Removed	Booking Declined
cancelled	Client cancelled	Removed	Removed
Only these five states exist.

8. Navigation Model (Technician)
The sidebar is the only navigation chrome.

Routes:

Code
/ → Calendar
/clients → Clients
/treatments → Treatments
/bookings → Bookings (future)
/budget → Budget
/settings → Settings
/settings/licensing → Licensing
No header

No bottom tab bar

No top navigation

Sidebar lives at:

Code
src/components/layout/app-sidebar.tsx
9. Navigation Model (Client Portal)
Routes:

Code
/portal/login
/portal/availability
/portal/book
/portal/appointments
/portal/account
No sidebar

Minimal top bar

Always Professional palette

10. Offline‑First Behaviour
Database stored in IndexedDB

App works fully offline

WASM loads on first visit

All CRUD operations local

Sync engine mirrors to Supabase when online

11. Development Notes
All files must follow kebab-case

All components must use named exports

No barrel files except components/ui/

No Git workflow required

All time formatting must use date-format-utils.ts

All clash logic must use clash-detection-utils.ts

All folder structure must follow STRUCTURE.md  v2.4

Schema drift triggers Schema Realignment Protocol

12. The “Boss Rule”
The technician always has the final say:

Buffers can be overridden

Clashes can be forced

Personal mode is private

Client portal never exposes sensitive data