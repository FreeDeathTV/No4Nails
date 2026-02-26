**AI-TRUTH-TABLE.md – Allowed Values for All AI Agents**

**Version:** 2.5 (ADR 016 Schema Alignment)

**Source of Truth:** This file defines every allowed category, value, and pattern in The Nail Room at No4 (TNR) system. If a value is not listed here, AI MUST assume it does not exist.

**1\. Allowed Feature Modules (src/features/\*)**

calendar, clients, bookings, treatments, colours, payments, portal, budget, settings.

**2\. Allowed Top-Level Folders (src/\*)**

Plaintext

BOOKING/SRC

├── app/ # Next.js App Router (Routes & Pages)

├── components/ # Shared UI (layout/ and ui/)

├── db/ # Drizzle schema and PGlite client

├── features/ # Domain-specific logic (components, hooks, utils)

├── lib/ # Global utilities, types, and validators

├── stores/ # Zustand state management

└── styles/ # Globals and themes (personal/professional)

**3\. Allowed Booking States (The State Machine)**

| 
**State**

 | 

**Meaning**

 |
| --- | --- |
| 

**draft**

 | 

Client started booking, no payment yet.

 |
| 

**deposit\_paid**

 | 

Deposit complete, **Amber (Pending)** on Tech calendar.

 |
| 

**confirmed**

 | 

Technician approved, **Indigo/Violet** on Tech calendar.

 |
| 

**rejected**

 | 

Technician declined; slot released.

 |
| 

**cancelled**

 | 

Client cancelled; slot released.

 |

**4\. Allowed Calendar Colours (Tailwind Tokens)**

**Professional Mode**

-   **Background:** neutral-50, rose-50
-   **Accents:** rose-400
-   **Confirmed:** indigo-200/300, violet-200/300
-   **Pending:** amber-300
-   **Anonymous Blocks:** neutral-300
-   **Personal Events (Masked):** grey with “PA” label.

**Personal Mode**

-   **Background:** emerald-50, violet-50
-   **Accents:** emerald-500, violet-600
-   **Personal Events:** amber-300/400

**5\. Allowed Routes (Technician & Portal)**

-   **Tech:** /, /bookings, /clients, /treatments, /budget, /settings, /settings/licensing.
-   **Portal:** /portal/login, /portal/availability, /portal/book, /portal/appointments, /portal/account.

**6\. Allowed Data Model Entities & Fields**

-   **Entities:** appointments, clients, treatments, colours, settings.
-   **Join/Support Entities:** appointment_colours, appointment_notes, client_notes, appointment_treatments, db_version, sync_state.
-   **Mandatory Pivot Fields:**
    -   appointments.buffer\_duration\_minutes (Replaces prep/cleanup).
    -   appointments.start\_time (ISO timestamp).
    -   portal\_enabled, login\_passcode\_hash, login\_token (Client access).
-   **Forbidden Stored Fields (per ADR 016):**
    -   appointments.end_time (must be calculated)
    -   appointments.service_duration_minutes
    -   appointments.total_duration_minutes
    -   appointments.total_price
    -   appointments.colour_id

**7\. Allowed Time & Logic Patterns**

-   **Interval Logic:** end\_time = start\_time + treatments.service\_duration\_minutes + appointments.buffer\_duration\_minutes.
-   **UI Display:** **12-hour format (h:mm a)** via date-format-utils.ts.
-   **Data Persistence:** **24-hour/ISO format** only.
-   **Personal Events (ADR 022):** Timed personal events have non-null start\_time and participate in clash detection; untimed and all-day personal events have is\_personal = true, may use null start\_time with buffer\_duration\_minutes = 0, and do not participate in clash detection.

**8\. Allowed File Naming & Export Patterns**

-   **Files:** kebab-case only (e.g., booking-form.tsx, use-clash-detection.ts).
-   **Exports:** **Named exports only**. Default exports **BANNED** (except Next.js page/layout).
-   **Imports:** Absolute imports (@/) for cross-feature; relative imports only within the same folder.
-   **Barrel Files:** Barrel files (index.ts) are banned everywhere except src/components/ui/.

**9\. Canonical Column Names (Sync Engine MUST use these)**

**appointments**

```
id
client_id
treatment_id
start_time
booking_status
buffer_duration_minutes
is_personal
is_all_day
personal_title
notes
stripe_payment_intent_id
medical_notes_acknowledged_at
created_at
updated_at
```

**client_notes**

```
id
client_id
appointment_id
note
created_at
updated_at
```

**treatments**

```
id
name
price
service_duration_minutes
buffer_duration_minutes
shorthand
category
colour_ids
created_at
updated_at
```

**colours**

```
id
name
hex_value
created_at
updated_at
```

**settings**

```
id
portal_enabled
login_passcode_hash
login_token
created_at
updated_at
```

**sync_state**

```
id
local_timestamp
cloud_timestamp
```
