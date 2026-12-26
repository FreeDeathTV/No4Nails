# ADR 026: On-Device Diary, No Cloud Database

## Status
Accepted

## Date
2026-12-26

## Context
The product promise is a diary the nail tech controls: it works offline, has no monthly bill, and no company holds her client list. The app had drifted into a Windows desktop build plus a Supabase sync that never worked. A Windows app cannot run on the iPad the workflow is designed around.

## Decision
- The app is a web app added to the Home Screen. It builds to plain files (`out/`) that any web host can serve.
- The diary is a PGlite (Postgres) database in the device's IndexedDB. It is the only copy.
- The service worker saves every app file at install, so the app opens with no connection.
- Electron, Supabase and all sync code and tables are removed.
- Only one tab may open the diary at a time, because two writers would damage it.
- Schema statements only ever create what is missing. Nothing drops a table at start-up.
- Restoring a backup is one transaction: it all succeeds, or the current diary is kept.

## Consequences
- Losing the device without a backup loses the diary. The app must make backups easy and remind people.
- Safari can delete data belonging to a site that is only opened in a tab, so the app tells iPad and iPhone users to install it first.
- Backup files are not encrypted yet. That is stage 2.
- Client self-booking needs a small online service. That is stage 5, and it must never hold the client list.
- The old portal screens were mock-ups with invented appointments. They are kept in `src/app/_portal`, which is not built into the app.

## Clients on old installs
The February 2026 Windows app kept its data in its own folder on that computer. This version does not read it.
