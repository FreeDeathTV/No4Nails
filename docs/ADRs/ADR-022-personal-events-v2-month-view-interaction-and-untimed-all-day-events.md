ADR 022: Personal Events v2 — Month View Interaction & Untimed/All‑Day Events
Status
Accepted

Date
2026‑02‑14

Author
Daniel

Context
The current Month View behaviour is inherited from Week View logic:

Tapping a day in Month View switches to Week View

The Professional booking card opens

User is forced into creating a professional appointment

This behaviour is not defined in Workflow.md and does not match the intended purpose of Month View, which is the technician’s Personal Mode.

Workflow.md defines:

Month View = Personal Mode

Personal events stored as appointments with is_personal = true

Personal events show full detail in Personal Mode

Personal events masked as “PA” in Professional Mode

However, it does not define:

How personal events are created from Month View

Untimed personal notes

All‑day personal events

Personal vs Professional choice

Month View interaction rules

Clash detection rules for untimed/all‑day events

To support real‑world technician planning (doctors visits, birthdays, bills, reminders, driving tests, etc.), Month View must support personal events directly, without forcing a mode switch.

This requires a workflow change and therefore an ADR.

1. Problem
Month View currently behaves like a stretched Week View:

No personal event creation

No untimed notes

No all‑day events

No Personal/Professional choice

No Month‑View‑specific modal

No clear workflow definition

This prevents technicians from using the calendar for real personal planning.

2. Decision
2.1 Month View Interaction Rule
When the user taps a day in Month View:

A modal appears

Modal contains a dropdown:

Personal

Professional

This replaces the current behaviour of jumping to Week View.

2.2 Personal Event Creation (New Behaviour)
If the user selects Personal:

Open a Personal Event Card with the following fields:

Title (required)

All‑day toggle (optional)

Start time (optional)

Duration (optional)

Colour (optional)

2.3 Personal Event Types
Timed Personal Event

Has start time + duration

Blocks time

Included in clash detection

Stored as appointment with:

Code
is_personal = true
client_id = null
treatment_id = null

Untimed Personal Note

No start time

No duration

Does NOT block time

Appears as a badge at the top of the day cell

Stored as appointment with:

Code
is_personal = true
client_id = null
treatment_id = null
start_time = null
buffer_duration_minutes = 0

All‑Day Personal Event

“All‑day” toggle enabled

Does NOT block time

Appears at top of day cell

Stored as appointment with:

Code
is_personal = true
is_all_day = true
client_id = null
treatment_id = null
start_time = null
buffer_duration_minutes = 0

2.4 Professional Event Creation (Existing Behaviour)
If the user selects Professional:

Switch to Week View

Open booking card

Pre‑select the tapped date

This preserves the existing professional workflow.

2.5 Data Model Impact
Add one new optional field to appointments:

Code
is_all_day boolean default false

No other schema changes.

Untimed notes and all‑day events use:

Code
start_time = null
buffer_duration_minutes = 0

2.6 Display Rules
In Month View (Personal Mode)

Timed personal events → small coloured blocks

All‑day events → badges at top

Untimed notes → badges at top

Professional appointments → de‑emphasised

In Week View (Professional Mode)

All personal events masked as “PA”

Timed personal events block time

Untimed/all‑day events do NOT block time

2.7 Clash Detection Rules
Timed personal events participate in clash detection

Untimed and all‑day personal events do NOT

Professional appointments unchanged

2.8 Navigation Rules
Month View = Personal Mode

Week View = Professional Mode

Switching views switches modes automatically

3. Consequences
Positive

Month View becomes a real personal planner

Technicians can add birthdays, bills, reminders, holidays

Personal events no longer force a mode switch

Professional workflow remains untouched

Clear separation of personal vs professional

Fully aligned with Workflow.md and salon reality

No drift or ambiguity

Negative

Requires UI work (new modal + personal event card)

Requires small schema update (is_all_day)

Requires updates to clash detection logic

4. Notes
This ADR supersedes the implicit behaviour inherited from Week View.

Workflow.md, Data‑Model.md, AI‑TRUTH‑TABLE.md, and Navigation.md must be updated accordingly.

No changes to sync engine required — personal events remain appointments.

