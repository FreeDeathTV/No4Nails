ADR‑05 — Supabase Client Initialization Must Be Deterministic and Non‑Nullable
Status
Accepted

Context
The previous Supabase client implementation allowed:

ts
export const supabase = ... ? createClient(...) : null;
This created a nullable client, which caused:

TypeScript build failures (supabase is possibly null)

inconsistent behaviour between dev and production

runtime cloud‑sync failures

potential for partial uploads or downloads

risk of corrupting the local PGlite database

silent data loss if sync ran with an invalid client

Cloud sync is a mission‑critical feature.
It must be deterministic, safe, and impossible to run in a half‑configured state.

Decision
The Supabase client must never be null.

If required environment variables are missing or invalid:

the application must fail fast

the build must not proceed

cloud sync must not attempt to run

The client is now created unconditionally:

ts
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !key) {
  throw new Error('Supabase environment variables missing.');
}

export const supabase = createClient(url, key);
Rationale
This guarantees:

deterministic Supabase initialization

no nullable client

no defensive checks scattered across sync code

safe upload and download operations

protection against partial syncs

protection against corrupted local DB state

clear developer expectations

predictable build behaviour

Cloud sync must either:

run safely

or not run at all

There is no acceptable middle state.

Developer Impact
Developers must ensure:

.env.production.userno4 contains valid Supabase credentials

.env.local contains dev credentials

builds will fail if credentials are missing

cloud sync code can assume a valid Supabase client

No more nullable checks are required in sync functions.

User Impact
Users benefit from:

safer cloud backups

no silent sync failures

no corrupted local data

predictable behaviour across devices

Consequences
Builds fail early if Supabase is misconfigured

Sync code becomes simpler and safer

Environment configuration becomes a required part of onboarding

Notes
This ADR supersedes any previous behaviour where the Supabase client could be null or optional.