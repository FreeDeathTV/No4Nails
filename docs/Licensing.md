> **Not in use.** The licence screen was removed on 26 December 2026. It never worked, and nothing in the app needs a licence. Kept only as a record of the earlier idea.

Licensing & Activation – The Nail Room at No4 Booking System
Version 2.5 — Local‑First, Offline‑Verified, Zero‑Backend
The app is distributed as a free, fully functional Progressive Web App with a generous Demo Mode.
Full, unrestricted access requires a one‑time offline activation key tied to the device.

The licensing system is 100% local‑first, offline‑verified, and requires no backend server.

1. Modes
The system operates in two licensing modes:

1.1 Demo Mode (default on first install)
Demo Mode is designed to let technicians experience the full booking loop while enforcing a small set of limits.

Calendar & Navigation
Professional Mode only

Week View only

No Personal Mode

No Month View

No personal event creation/editing

Client Limits
Maximum 15 client records

Attempt to create the 16th client →
Toast:  
“Demo limit reached (15 clients). Unlock for unlimited access.”

Features Available in Demo Mode
All core business features remain available:

Appointment creation

Smart Buffer scheduling

Clash detection + override

Treatment catalog (full editing)

Colour/builder history

Marking appointments as completed

Sales screen + payment received

Budget page (basic revenue tracking)

Settings page (basic preferences)

Client Portal access (with restrictions below)

Client Portal in Demo Mode
Clients can log in

Clients can view availability

Clients can request bookings

Deposits still required

Technician can confirm/reject normally

Goal of Demo Mode
Let the user experience the entire booking lifecycle, including client‑side flow, so the value of unlocking is obvious.

1.2 Full Mode (after activation)
Full Mode unlocks the complete system.

Unlocked Features
Unlimited clients

Personal Mode enabled

Month View enabled

Personal event creation/editing

“PA” masking in Professional Mode

All pages & features unrestricted

Client Portal fully supported

No artificial limits

Booking Logic
Deposit + confirmation workflow unchanged

Smart Buffer logic unchanged

Portal behaviour unchanged

2. Activation Flow (Offline, One‑Time)
Activation is fully offline and requires no server.

Step‑by‑Step
Technician opens Settings → Licensing

Taps Generate Code

App computes a stable device fingerprint hash

Displays a 16–32 character activation request code

Technician sends the code to the developer/admin

Developer generates a signed activation key

HMAC or JWT

Tied to the device fingerprint

Optional expiry: 1 / 3 / 5 years or lifetime

Technician pastes activation key into the app

App verifies signature using embedded public key

If valid:

Activation status stored encrypted in IndexedDB

App switches to Full Mode

Success message + restart prompt if required

No internet is required for verification.

3. Device Fingerprint Generation
The fingerprint is stable, non‑identifying, and privacy‑respecting.

Inputs (hashed with SHA‑256)
Normalised navigator.userAgent

screen.width × screen.height × screen.colorDepth

Intl.DateTimeFormat().resolvedOptions().timeZone

navigator.hardwareConcurrency

Optional: canvas fingerprint hash

Properties
Stable per device

Does not identify a person

Only the hashed fingerprint is ever shown or stored

4. Implementation Notes
Activation status stored as encrypted JSON in IndexedDB

Public verification key embedded in the app bundle

No server calls required

Demo client limit enforced via:

Code
SELECT COUNT(*) FROM clients >= 15 → block insert
Dev mode: environment flag or localStorage override

5. Client Portal Licensing Behaviour
Portal access is allowed in both Demo and Full Mode.

Demo Mode Portal Rules
Max 15 clients still enforced

No Personal Mode

No Month View

Booking flow unchanged

Deposit + confirmation workflow unchanged

Full Mode Portal Rules
No restrictions

Portal mirrors technician’s data via Supabase (ADR 015)

Activation does not affect Stripe behaviour.

6. Expiry & Renewal
Time‑Limited Keys
Expiry checked on app load

Expired keys revert to Demo Mode

Lifetime Keys
No expiry

No renewal required

Renewal Flow
Technician generates a new device code

Developer issues a new activation key

7. Governance Rules
Any change to:

Licensing behaviour

Demo Mode limits

Activation flow

Fingerprint generation

Portal licensing rules

requires:

Updating this document

Updating STRUCTURE.md  (if file placement changes)

Updating Navigation.md  (if UI changes)

Creating or updating an ADR

Unapproved licensing changes = reject.