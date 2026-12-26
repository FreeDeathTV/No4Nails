# The Nail Room (No4Nails)

An appointment diary for solo nail techs. It runs on an iPad, phone or computer, works offline, and keeps the client list on the device.

**Status:** in development. Don't use it for real clients yet.

## Run it

Needs Node 20 or later.

```bash
npm install
npm run dev          # development, http://localhost:3000
npm run build        # builds the finished app into out/
npm run preview      # serves out/ on this computer
```

`out/` is plain files, so any HTTPS web host can serve it.

## Test it

```bash
npm run typecheck
npm test             # quick checks
npm run build && npm run test:app   # drives the real app in Chrome, including offline and restore
```

## Install it on an iPad

1. Open the web address in Safari.
2. Tap Share, then Add to Home Screen.
3. Open it from the Home Screen once while online. After that it works offline.

## Your data

Everything is stored on the device. There is no server and no account. Use Settings, then Export Data, to save a backup. Backup files are not encrypted yet, so keep them somewhere private.

Design decisions are in `docs/`. Start with `docs/ADRs/ADR-026-on-device-diary.md`.
