ADR‑05 — ADR Enforcement Guard & Architectural Record Index Contract
Status
Accepted

Context
The project now uses automated architectural guards to prevent drift, enforce consistency, and ensure that all architectural decisions remain discoverable and auditable.

The ADR Enforcement Test (tests/adr-enforcement/adr-enforcement.test.ts) requires:

A canonical ADR index file

A stable location for ADR documentation

A machine‑readable list of ADRs

A single source of truth for ADR numbering and titles

The test currently fails when the ADR index file is missing:

Code
ENOENT: no such file or directory, open 'docs/Architecture-Decision-Records.md'
This indicates that ADR indexing is now a required architectural contract, not optional documentation.

Decision
All ADRs must be indexed in a single canonical file:

Code
docs/Architecture-Decision-Records.md
This file must:

Exist at all times

Contain a sequential list of ADRs

Include ADR number and title

Reflect the current state of architectural decisions

Be updated whenever a new ADR is added

The ADR Enforcement Guard will fail the build if:

the file is missing

the file is empty

the ADR list is incomplete

ADR numbering is out of sequence

ADR titles do not match their corresponding documents

Rationale
This ensures:

deterministic ADR discovery

consistent developer onboarding

no orphaned architectural decisions

no drift between code and governance

automated enforcement of architectural discipline

a single, authoritative index for all ADRs

The ADR index becomes part of the architecture contract, not a convenience.

Developer Impact
Developers must:

update the ADR index whenever a new ADR is created

maintain sequential numbering

ensure titles match the ADR documents

commit the index file with the ADR itself

Failure to do so will cause:

npm run test:guards to fail

CI to block merges

builds to be rejected

User Impact
None directly.
Indirectly, users benefit from:

more stable architecture

fewer regressions

predictable behaviour across releases

Consequences
ADR creation becomes a formal, enforced workflow

The ADR index becomes a required artifact

The test suite acts as a governance gatekeeper

Architectural drift is caught immediately

Notes
This ADR supersedes any previous informal ADR documentation practices.
ADR‑01 through ADR‑04 must be added to the index immediately.