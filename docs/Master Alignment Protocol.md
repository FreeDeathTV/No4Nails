Master Alignment Protocol (v2.5 — Schema-Aligned)
This protocol defines the mandatory steps every AI coder must follow before writing or modifying any code in The Nail Room at No4 (TNR).
If any step fails, development must stop immediately.

Step 1 — Structural Canonicalization (Folder, Naming, Imports)
1.1 Location Check
Verify the file is in the correct canonical folder:

Components → src/features/<domain>/components/

Hooks → src/features/<domain>/hooks/

Utils → src/features/<domain>/utils/

Stores → src/stores/

Schema → src/db/schema.ts

SQL Schema → src/db/schema-sql.ts

No new folders may be created unless approved via ADR.

1.2 Export Rule
Named exports ONLY

export default is BANNED except:

page.tsx

layout.tsx

route.ts

1.3 Import Rule
Use absolute imports (@/…) across features

Use relative imports only within the same feature folder

No cross‑feature relative imports

No barrel files except in src/components/ui/

1.4 File Naming
All files/folders must be kebab-case

Components must be PascalCase functions

Hooks must be use-*.ts

Types must be *-types.ts

Step 2 — Schema Alignment (CRITICAL STOP CONDITION)
If the schema is out of alignment, STOP ALL DEVELOPMENT.
Enter Schema‑Realignment Mode immediately.

2.1 Schema Consistency Check
Ensure:

schema.ts matches Data‑Model v2.3

schema-sql.ts matches schema.ts exactly

Supabase schema matches local schema

No forbidden fields exist

No missing fields exist

No wrong enums exist

No deprecated fields exist

No extra fields exist

2.2 ADR Compliance
ADR 012 → Smart Buffer

ADR 013 → 12‑hour UI / 24‑hour persistence

ADR 014 / 014.1 → PGlite via IndexedDB

ADR 015 → Supabase as replication target only

2.3 STOP Condition
If any mismatch is found:

Do not continue feature work

Do not write UI

Do not write logic

Do not write sync code

Do not write portal code

Fix schema first.

Step 3 — Logic & Domain Alignment (ADRs)
3.1 Smart Buffer (ADR 012)
Total Block = service_duration_minutes + buffer_duration_minutes

No prep_duration

No cleanup_duration

No stored end_time

No stored total_duration_minutes

No stored service_duration_minutes on appointments

3.2 12‑Hour Display (ADR 013)
All UI time must pass through:

Code
@/lib/utils/date-format-utils.ts
UI = h:mm a

DB = ISO / 24‑hour

3.3 Local‑First Persistence (ADR 014 / 014.1)
PGlite via idb://

No OPFS AccessHandle

No server‑side DB logic

3.4 Cloud Sync (ADR 015)
Supabase mirrors schema exactly

No schema drift allowed

Sync uses timestamp comparison

Uploads must use atomic dynamic import

Step 4 — Data Model Integrity (Truth‑Table Alignment)
4.1 Naming
All DB fields must be snake_case

All API payloads must be snake_case

4.2 Booking State Machine
Allowed states only:

Code
draft → deposit_paid → confirmed → rejected → cancelled
4.3 Personal Mode
is_personal = true → show “PA” in Professional Mode

Show personal_title only in Personal Mode

4.4 No Forbidden Fields
Forbidden fields include:
end_time
service_duration_minutes (in appointments)
total_duration_minutes
total_price
status (wrong enum)
appointments.colour_id (single FK)

Step 5 — File Standards & Preservation
5.1 Size Limits
Max 300 lines

Extract at 280 lines

5.2 Minimalism
Modify only what is required to achieve alignment.
Do not refactor unless explicitly instructed.

Component Alignment Checklist
Checkpoint	Target Standard	Source
Location	src/features//components/	STRUCTURE.md
Exports	Named exports only	CONTRIBUTING.md
Imports	Absolute @/ paths	STRUCTURE.md
Time Format	Must use date-format-utils.ts	ADR 013
Durations	service + buffer	ADR 012
State Machine	Allowed 5 states only	AI-TRUTH-TABLE.md
Schema Safety	No forbidden fields	Data‑Model v2.3
Personal Mode	“PA” masking rules	TRUTH‑TABLE
