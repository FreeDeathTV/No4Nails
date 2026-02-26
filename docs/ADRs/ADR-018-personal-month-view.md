ADR‑018: Personal Mode Month View
Status
Accepted

Date
2026‑10‑24

Context
The system requires a Month View to support long‑range personal planning for the technician.
According to Workflow.md, the Month View belongs exclusively to Personal Mode.

Key constraints from workflow:

Switching to Month View must force the application into Personal Mode.

Switching back to Week View must force the application into Professional Mode.

Personal Mode allows free placement of personal events without availability restrictions.

Client appointments must remain visible but de‑emphasised to avoid visual noise.

The technician must be able to:

View a full calendar month

Add personal events directly

Ignore professional scheduling constraints

See client bookings only as contextual background

Decision
1. Component Architecture
A new component will be created:

Code
src/features/calendar/components/month-view.tsx
Responsibilities:

Render a standard month grid (7×5/6)

Display personal events with full detail

Display client appointments in a de‑emphasised style

Handle click‑to‑create personal events

2. Mode Coupling (Workflow 2.1)
Month View is strictly bound to Personal Mode.

Rules:

Selecting Month view → AppMode = Personal

Selecting Week view → AppMode = Professional

No other mode/view combinations are permitted

This enforces the separation between:

Client Work (Week View)

Life Planning (Month View)

3. Visuals (Workflow 2.2)
Palette
Use the Personal palette (Emerald/Violet tokens).

Personal Events
Render with full detail (title, time)

Use Amber/Emerald accents

Client Appointments
Render as low‑opacity blocks

Minimal detail (e.g., “Booked”)

No hover interactions

No click actions

This keeps the focus on personal planning.

4. Interaction (Workflow 2.3)
Clicking a day cell
Opens:

Code
PersonalEventForm
Pre‑filled with:

selected date

no client

no treatment

is_personal = true

Restrictions
No Smart Availability

No conflict detection

Personal events may overlap client appointments

Personal events may overlap each other

This is intentional and required by workflow.

5. Data Persistence
Personal events are stored in the appointments table with:

Code
is_personal = true
client_id = null
treatment_id = null
Other fields:

start_time = selected date/time

duration_minutes = user‑defined

booking_status = confirmed

notes optional

This keeps personal events unified with the existing appointment system.

Consequences
CalendarHeader
Must add a Month option to the view switcher.

Calendar State Machine
Switching views must trigger mode changes:

Month → Personal

Week → Professional

Calendar Feature
Must support:

Rendering month grid

Rendering personal events

Rendering client appointments in de‑emphasised form

Click‑to‑create personal events

UX Outcome
This completes the separation between:

Client Workflows (Week View)

Personal Life Planning (Month View)

The technician gains a clean, distraction‑reduced monthly planner.