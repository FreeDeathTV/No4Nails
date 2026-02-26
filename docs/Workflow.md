Workflow — The Nail Room at No4 Booking System
Version 2.5 — Real UI, Real Logic, Drift‑Protected
This document defines the authoritative behavioural workflow of the TNR Booking System.
It describes how the technician uses the app, how personal planning works, how the client portal behaves, and how bookings move through their lifecycle.

This document must remain aligned with:

AI‑CONTRACT.md

AI‑TRUTH‑TABLE.md

STRUCTURE.md  v2.4

CONTRIBUTING.md  v2.4

ADR 012–015

Data‑Model.md v2.2

Navigation.md

Any workflow change requires updates to all relevant documents.

1. Technician Workflow (Professional Mode)
Professional Mode is the default working mode.
It uses the Professional palette (rose/beige/neutral) and exposes all business‑facing features.

1.1 Start of Day
Open the app (iPad Home Screen or desktop browser).

The app loads directly into the Calendar Week View (/).

The sidebar is visible (desktop) or collapsible (iPad).

Local database hydrates automatically from IndexedDB (idb://).

Settings, treatments, clients, and appointments load instantly.

1.2 Viewing Today’s Schedule
Confirmed appointments appear in indigo/violet.

Personal events appear as “PA” (masked).

Pending client bookings appear in amber with label Pending Confirmation.

Cancelled or rejected bookings do not appear.

Time is always shown in 12‑hour format.

1.3 Opening an Appointment
Tapping an appointment opens the Appointment Card modal:

Client initials

Treatment(s)

Start time (12‑hour)

Computed end time (service + buffer)

Notes

Colours used

Visit history

Colour history (with last‑used date + usage count)

Status

Cancel button

“Mark Completed” button

1.4 Creating a New Appointment
Tap an empty slot → Booking Form opens:

Select client

Select treatment(s)

Start time (12‑hour picker)

Smart availability filtering:

If an 11:00 appointment lasts 1h + 15m buffer → earliest next slot = 12:15

If override is enabled → earliest next slot = 11:00 + service duration only

Buffer (default 15m, override allowed)

Notes

Closing the form (tap outside or press Close) returns to the calendar.

Smart Buffer Logic:  
end_time = start_time + service_duration + buffer_duration

Clash detection runs automatically.

1.5 Completing an Appointment
When the service is finished:

Technician taps the appointment block

Adds notes, colours, products used

Marks appointment as completed

Visit count increments

Sales screen appears:

Client details

Treatments + durations

Colours used

Editable price

Discount dropdown

Technician taps Payment Received

A 2–3 second confirmation popup appears

Rebooking modal appears with suggested dates based on:

Client preference

Treatment default interval

2. Personal Workflow (Personal Mode)
Personal Mode is for technician‑only planning.
It uses the Personal palette (emerald/violet).

2.1 Switching Modes
Mode is determined by the calendar view:

Week view → Professional Mode

Month view → Personal Mode

Switching views switches modes automatically.

2.2 Personal Mode Behaviour
Sidebar switches to emerald/violet

Calendar background changes

Personal events show full detail

Client appointments remain visible but de‑emphasised

Month view becomes available

2.3 Creating Personal Events (Month View)
When the technician taps a day in Month View:

A modal appears with a choice:

Personal

Professional

Selecting Personal opens a Personal Event Card with:

Title (required)

All‑day toggle (optional)

Start time (optional)

Duration (optional)

Colour (optional)

Personal events created from Month View are stored as appointments with:

Code
is_personal = true
client_id = null
treatment_id = null

There are three personal event types:

Timed Personal Event
Has start time and duration, blocks time, and participates in clash detection.

Untimed Personal Note
Has no start time or duration, does not block time, and appears as a badge at the top of the day cell.

All‑Day Personal Event
Uses the All‑day toggle, does not block time, and appears at the top of the day cell.

Selecting Professional from the Month View modal:

Switches to Week View (Professional Mode)

Opens the booking card

Pre‑selects the tapped date for the professional appointment flow.

2.4 Privacy Rules
In Professional Mode:

Personal events appear as “PA”

No title or metadata is shown

They still block time for clash detection

3. Smart Buffer Logic (Authoritative)
Defined in ADR 012
3.1 Buffer Rules
Treatments do not store prep/cleanup

Appointments store buffer_duration_minutes

Default buffer = 15 minutes

Technician may override

Client Portal always uses default buffer

3.2 Duration Calculation
Code
Total Block = service_duration_minutes + buffer_duration_minutes
3.3 Clash Detection
Clash detection uses:

start_time

computed end_time

Smart Buffer interval

Timed personal events (with start time and duration); untimed and all‑day personal events do not participate in clash detection and do not block time.

4. Time Display Rules (Authoritative)
Defined in ADR 013
4.1 UI Display
All times shown in 12‑hour format (h:mm a)

All formatting must use:

Code
@/lib/utils/date-format-utils.ts
4.2 System Logic
All timestamps stored as 24‑hour ISO

All calculations use 24‑hour format

No hardcoded time strings allowed

5. Client Portal Workflow
The Client Portal is a simplified, secure, client‑facing interface.

5.1 Login Flow
Technician enables portal access

System generates one‑time login token

Client sets passcode

Client logs in via /portal/login

Portal reads from Supabase mirror (ADR 015).

5.2 Availability View
Shows available slots

Other clients’ bookings appear as anonymous blocks

Personal events are never visible

Times shown in 12‑hour format

5.3 Booking Flow
Client selects slot

Booking created as draft

Client pays deposit

Booking becomes deposit_paid

Technician sees Pending Confirmation

Technician confirms or rejects

5.4 Client Appointment List
Shows:

Upcoming appointments

Past appointments

Deposit status

Confirmation status

5.5 Client Permissions
Cannot edit pending bookings

Can cancel if policy allows

Cannot see other clients

Cannot see personal events

6. Booking Status Lifecycle (AI‑TRUTH‑TABLE)
Status	Meaning	Technician View	Client View
draft	Slot selected, no payment	Grey/temporary	Hidden
deposit_paid	Deposit successful	Amber (Pending)	Awaiting Confirmation
confirmed	Approved by tech	Indigo/Violet	Confirmed
rejected	Declined by tech	Removed	Booking Declined
cancelled	Client cancelled	Removed	Removed
Only these five states exist.

7. End‑of‑Day Workflow
7.1 Review Completed Appointments
Mark as paid

Add notes

Record colours

Update client history

7.2 Review Revenue
Open Budget page

View totals

View treatment popularity

7.3 Personal Planning
Switch to Personal Mode

Add personal events

Plan next day/week

8. Offline‑First Behaviour
All data stored in IndexedDB via PGlite

App works fully offline

WASM loads on first visit

All CRUD operations local

Sync engine mirrors to Supabase when online

Stripe requires internet only for deposit

9. Workflow Change Rules
Any change to:

Booking flow

Buffer logic

Time formatting

Personal mode behaviour

Client portal behaviour

Navigation

Status lifecycle

requires updates to:

Workflow.md

Navigation.md

STRUCTURE.md

Relevant ADRs

Unapproved workflow changes = reject.
