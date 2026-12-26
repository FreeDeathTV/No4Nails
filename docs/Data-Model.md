Data‑Model.md — Canonical Schema (Aligned v2.5)
PGlite on the device (ADR 026)  
All timestamps stored as timestamptz (ISO 24h).
All UI rendered via date-format-utils.ts.

1. Database Schema Alignment (PGlite / Drizzle)
This schema is the single source of truth for:

PGlite in the device's IndexedDB (ADR 026). There is no cloud copy.

Table: clients
Field	Type	Notes
id	uuid (pk)	Primary key
name	text	Required
initials	text	2–3 chars, used for calendar blocks
phone	text	Optional
notes	text	General notes + allergies
visit_count	int	Incremented only on completed appointments
preferred_rebooking_interval_weeks	int	Null = use treatment default
portal_enabled	boolean	Default: false
login_passcode_hash	text	Null unless portal enabled
login_token	text	One‑time login token
last_login_at	timestamptz	Null unless portal login occurred
All fields above are permitted under Phase 1–7 roadmap.

Table: treatments
Field	Type	Notes
id	uuid (pk)	Primary key
name	text	e.g., “Full Set + Gel”
service_duration_minutes	int	Required
buffer_duration_minutes	int	Required (replaces prep/cleanup)
default_rebooking_interval_weeks	int	Typically 3–4 weeks
shorthand	text	Optional
category	text	Optional
price	numeric	Default price
is_active	boolean	Default: true
Per ADR 012 + ADR 016:  
prep_duration and cleanup_duration are deleted and must never return.

Table: appointments
Field	Type	Notes
id	uuid (pk)	Primary key
client_id	uuid (fk → clients)	Null for personal events
treatment_id	uuid (fk → treatments)	Null for personal events
start_time	timestamptz	Required for professional and timed personal events; null for untimed and all‑day personal events (ADR 022)
booking_status	enum	draft, deposit_paid, confirmed, rejected, cancelled
buffer_duration_minutes	int	Required; untimed and all‑day personal events use 0 (ADR 022)
is_personal	boolean	Default: false
is_all_day	boolean	Default: false; true only for all‑day personal events (ADR 022)
personal_title	text	Masked as “PA” in Professional Mode
notes	text	Visit‑specific notes
stripe_payment_intent_id	text	Optional
medical_notes_acknowledged_at	timestamptz	Optional
completed_at	timestamptz	Set when payment is taken at checkout; null until then (ADR 028)
amount_paid	int	Pence actually taken, after any discount
discount	int	Pence taken off
payment_method	text	cash, card, bank or other
online_request_id	text	The client's online request, if they booked online (ADR 029)
created_at	timestamptz	Required
updated_at	timestamptz	Required
Total Block Calculation (ADR 012 + ADR 016):  
service_duration_minutes + buffer_duration_minutes

Table: online_booking
Field	Type	Notes
id	int (pk)	Always 1: one row while the client booking page is on (ADR 029)
shop_id	text	Address of the page, and fingerprint of its key
public_key	text	Locks requests
private_key	text	Opens requests. Never leaves this device except in a backup
owner_secret	text	Proves to the postbox that this is her page
shop_name	text	Shown to clients
notice_minutes	int	Least warning before a visit
weeks_ahead	int	How far ahead clients can book
contact	text	Shown to clients, for questions and privacy requests

Table: appointment_notes
Field	Type
id	uuid
appointment_id	uuid (fk)
note	text
created_at	timestamptz
updated_at	timestamptz
Table: client_notes
Field	Type
id	uuid
client_id	uuid (fk)
appointment_id	uuid (fk → appointments)
note	text
created_at	timestamptz
updated_at	timestamptz
Table: appointment_treatments
Field	Type
id	uuid
appointment_id	uuid (fk)
treatment_id	uuid (fk)
Used for multi‑treatment appointments.

Table: appointment_colours
Field	Type
id	uuid
appointment_id	uuid (fk)
colour_id	uuid (fk)
Table: colours
Field	Type
id	uuid
name	text
hex_value	text
is_active	boolean
created_at	timestamptz
updated_at	timestamptz
Table: settings
Field	Type
id	uuid
portal_enabled	boolean
login_passcode_hash	text
login_token	text
created_at	timestamptz
updated_at	timestamptz
Table: db_version
Field	Type
id	uuid
version	int
applied_at	timestamptz
2. Smart Buffer Logic (ADR 012 + ADR 016)
Rules

Total Block = service_duration_minutes + buffer_duration_minutes

Clash detection must check the entire block

Technician may override buffer per appointment

Client Portal always uses Global Default Buffer (15m)

Where implemented

features/calendar/utils/clash-detection-utils.ts

features/bookings/utils/generate-slots.ts

3. State & Visual Flow Alignment (AI‑TRUTH‑TABLE)
Trigger	State Change	Visibility
Client selects slot	draft	Hidden from Tech
Stripe payment success	deposit_paid	Tech: Amber / Client: Pending
Tech approves	confirmed	Tech: Indigo/Violet
Tech rejects	rejected	Removed from calendar
Client cancels	cancelled	Released slot
No new states may be added.

4. File Structure Alignment (STRUCTURE.md)
Schema location  
src/db/schema.ts

Buffer logic  
src/features/calendar/utils/clash-detection-utils.ts

Time formatting  
src/lib/utils/date-format-utils.ts

State hydration  
src/stores/app-store.ts

5. Final Behavioural Constraints
No console.log — use lib/logger.ts

No hardcoded time strings — must use date-format-utils.ts

Personal Mode:

When is_personal = true, show “PA” in Professional Mode

Show personal_title only in Personal Mode

No schema drift allowed
