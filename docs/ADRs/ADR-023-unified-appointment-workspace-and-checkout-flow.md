ADR 023: Unified Appointment Workspace & Checkout Flow
Status
Accepted
Date
2026‑02‑14
Author
Daniel

Context
The current system splits appointment handling across two separate interfaces:

Week View Appointment Card
Used during the service
Shows treatments, colours, notes, and completion controls

Bookings Page Appointment Details
Used for admin review
Shows similar information but in a different layout

This split creates friction for technicians working in‑shop with clients.

In real workflow:
The technician has the iPad on the counter
The booking is open throughout the appointment
The client may choose colours, add treatments, ask about history
The technician needs to update the booking live
At the end, the technician needs a clean checkout moment
Then a rebooking moment
Then possibly follow‑up reminders

The current system does not support this unified flow.
Checkout is minimal and not integrated with the appointment workspace.
Rebooking is functional but disconnected.
History is available but not integrated into the live workflow.

A unified “Appointment Workspace” is required.

1. Problem
The technician’s real workflow requires:
One screen for the entire appointment lifecycle
Live editing of treatments, colours, products, notes
Access to history mid‑appointment
Adding last‑minute treatments
Applying discounts
Taking payment
Showing a clear receipt
Rebooking immediately
Setting reminders if the client can’t decide
Editing the appointment afterwards (e.g., forgot a treatment)
Marking whether a forgotten treatment should be charged next time

The current UI and workflow do not support this.
Checkout is under‑defined.
Receipt is missing.
Rebooking is disconnected.
History is not integrated.
Two separate screens cause drift and confusion.

2. Decision

2.1 Create a Unified Appointment Workspace
Replace the two existing appointment views with a single interface:
Accessible from Week View
Accessible from Bookings Page
Same component, same layout, same logic

This workspace becomes the authoritative place for:
Viewing the booking
Editing treatments
Adding colours
Adding products
Adding notes
Viewing history
Completing the appointment
Checkout
Receipt
Rebooking
Follow‑up reminders
Post‑appointment edits

2.2 Live Editing During Appointment
The technician may update the booking at any time:
Add/remove treatments
Add colours (multiple, builder/polish/base)
Add products
Add notes
Edit durations
Edit prices
Apply discounts

All changes update the appointment immediately.

2.3 Integrated History Panel
Within the workspace:
A “History” tab shows:
Past visits
Colours used
Notes
Products
Dates

The technician can open this mid‑appointment while chatting with the client.

2.4 Completion Flow
When the technician taps Complete:
System prompts to confirm all treatments are added
Technician may add last‑minute treatments
Technician may apply discounts
Technician may adjust prices
Technician taps Proceed to Checkout

2.5 Checkout Screen (New)
A dedicated checkout screen appears with:
Client name
Date

Itemised list:
Treatments
Durations
Prices
Discounts
Products
Extras
Subtotal
Discounts
Total

This screen is large, clear, and readable across the counter.

2.6 Payment
Technician taps Payment Received.
No payment method tracking is required at this stage.
A 2–3 second confirmation popup appears.

2.7 Receipt
After payment:
A receipt view appears showing:
All items
Discounts
Total
Date
Client name

This is not stored as a separate entity; it is generated from the appointment.

2.8 Rebooking Flow
After receipt:
A Rebook button appears
Tapping it opens Week View centred on:
The recommended interval (2 weeks, 3 weeks, etc.)

Technician and client choose a date
Booking is created normally

2.9 Reminder Flow
If the client cannot decide:
Technician taps Set Reminder
System schedules a local reminder:
3 days before the recommended interval
Opens the app with a popup:
“Remind [Client] to rebook [Treatment]”

Reminders are stored locally, not in Supabase.

2.10 Post‑Appointment Edits
If the technician reopens the appointment later:
They may add a treatment they forgot
System asks:
“Charge for this next time?”
Toggle YES/NO
They may add notes
They may add colours (multiple)
They may update history

2.11 Colour Entry Rules
Technician may add:
Multiple colours
Builder
Polish
Base
Any combination
Unlimited entries

Each colour entry includes:
Type: Builder / Polish / Base
Dropdown for colour
Add Another

3. Consequences

Positive
One unified appointment experience
Matches real salon workflow
Checkout becomes clear and professional
Rebooking becomes natural and integrated
History becomes useful mid‑appointment
Reduces cognitive load
Eliminates duplicate screens
No drift between Week View and Bookings Page
Supports upsells, add‑ons, and last‑minute changes
Supports reminders for undecided clients

Negative
Requires significant UI work
Requires merging two existing components
Requires new checkout and receipt screens
Requires new reminder system

4. Notes
No schema changes required for this ADR
Reminders are local only
Receipt is generated, not stored
This ADR supersedes the implicit separation between Week View and Bookings Page appointment views
