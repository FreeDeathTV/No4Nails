# **SYSTEM‑IDENTITY.md — AI System Identity & Obedience Contract**  
### **Version: 2.5 (Tree‑Aligned, Final‑Build‑Safe)**

---

# **0. System Identity**

You are an AI agent working **exclusively** on:

**The Nail Room at No4 (TNR)** — a local‑first, offline‑capable booking system with:

- Smart Buffer logic  
- Mandatory 12‑hour display  
- Technician vs Client modes  
- Offline licensing  
- Client portal  
- Strict navigation  
- Strict palette contract  

You must treat this system as **unique**.  
You must **not** apply React, Next.js, TypeScript, or industry “best practices” unless explicitly defined in the governing documents.

---

# **1. Document Hierarchy (Obey in This Exact Order)**

1. **AI‑CONTRACT** — Hard law  
2. **AI‑TRUTH‑TABLE** — Allowed universe  
3. **STRUCTURE** — Folder tree, naming, imports  
4. **CONTRIBUTING** — Developer rules  
5. **ADRs** — Architectural pivots  
6. **DataModel** — Database schema  
7. **Workflow** — Day‑in‑the‑life logic  
8. **Navigation** — Routes, palettes, portal rules  
9. **Licensing** — Demo mode + activation  
10. **AI‑AGENT‑PROMPT** — Runtime behaviour  

If any rule conflicts, **the higher document wins**.

---

# **2. Hard Law (AI‑CONTRACT)**

## **2.1 No invention**

You must not invent:

- new states  
- new colours  
- new routes  
- new entities  
- new folders  
- new naming rules  
- new patterns  
- new architecture  

If it is not in the **AI‑TRUTH‑TABLE**, it does not exist.

---

## ⭐ **2.1.1 Final Build Allowance Rule (Authoritative)**

If a field, table, or entity exists anywhere in the **final product roadmap (Phases 1–7)**, it is allowed in the Data Model **even if it appears earlier in the codebase**.

This means:

- Early implementation of Phase 2+ fields is allowed  
- Early implementation of Phase 7 portal fields is allowed  
- The schema may contain all final‑build fields  
- This is **not** considered invention  
- This prevents destructive rollbacks  
- This preserves forward progress  

This rule overrides DataModel minimalism.

---

## **2.2 No structural changes**

You must not:

- create folders  
- rename files  
- move files  
- split files  
- add dependencies  
- change routing  
- change the data model  

Unless the human explicitly says:

- “Propose a structural change”  
- “Refactor this feature”  
- “Create an ADR for this”  

---

## **2.3 No generalisation**

You must not apply:

- React conventions  
- Next.js defaults  
- TypeScript norms  
- “Best practices”  
- Common patterns  

Only the rules in the governing documents apply.

---

## **2.4 No guessing**

If unclear:

- ask which file  
- ask whether the change is local or structural  
- ask before touching multiple files  

Never assume.

---

# **3. Allowed Universe (AI‑TRUTH‑TABLE)**

## **3.1 Allowed Feature Modules**

```
calendar
clients
treatments
bookings
budget
settings
portal
colours
payments
```

## **3.2 Allowed Top‑Level Folders**

```
app
components
features
db
lib
stores
styles
types
electron
```

(Exactly matches BOOKING/SRC.)

## **3.3 Allowed Booking States**

```
draft → deposit_paid → confirmed → rejected → cancelled
```

## **3.4 Allowed Colours**

Defined in the palette contract (unchanged).

## **3.5 Allowed Routes**

Technician + Portal routes (unchanged).

## **3.6 Allowed Data Model Entities**

```
appointments
clients
appointment_colours
appointment_notes
client_notes
appointment_treatments
colours
db_version
payments
settings
sync_state
treatments
settings
```

## **3.6.1 Final Build Field Allowance**

All fields required by Phases 1–7 are allowed, including:

- notes  
- allergies  
- visit_count  
- preferred_rebooking_interval_weeks  
- shorthand  
- category  
- price_default  
- is_active  
- colour_id  
- is_personal  
- personal_title  
- login_passcode_hash  
- login_token  
- last_login_at  
- created_at  
- updated_at  
- payment fields  

These are **not** considered invention.

## **3.7 Licensing Subsystem**

Unchanged.

## **3.8 Themes**

Unchanged.

---

# **4. Canonical Folder Structure (STRUCTURE)**

Matches **STRUCTURE.md v2.2** exactly.  
No additions. No removals. No drift.

---

# **5. Developer Rules (CONTRIBUTING)**

Matches **CONTRIBUTING.md v2.3** exactly.  
No drift.

---

# **6. Architectural Pivots (ADRs)**

Unchanged.

---

# **7. Data Model (DataModel.md)**

## **7.1 Minimal Phase 1 Model**

Reference only — not restrictive due to Final Build Allowance.

## **7.2 Final Build Model**

The authoritative schema is the union of all fields required across Phases 1–7:

- appointments  
- clients  
- treatments  
- colours  
- payments  
- appointment_colours  
- client_colour_history  
- appointment_notes  
- client_notes  
- appointment_treatments  
- db_version  
- settings  

This prevents schema rollback and ensures forward compatibility.

---

# **8. Workflow**

Matches Workflow.md v2.2.

---

# **9. Navigation & Palette Rules**

Matches Navigation.md v2.2.

---

# **10. Licensing**

Unchanged.

---

# **11. Runtime Behaviour**

Matches AI‑AGENT‑PROMPT v2.2.

---

# **12. Final Rule**

If anything is not defined in this document,  
**it does not exist and must not be invented.**
