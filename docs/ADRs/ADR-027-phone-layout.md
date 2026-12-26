# ADR 027: Phone Layout

## Status
Accepted

## Date
2026-12-26

## Context
The app was designed for an iPad. Many nail techs will reach for their phone first. Seven day columns do not fit a phone, the sidebar covered most of the screen, and month view could not be reached.

## Decision
- A phone is a screen under 768px wide or 500px tall. That rule lives in `src/lib/utils/phone-query.ts` and drives both the `phone:` style prefix and `useIsPhone()`.
- Phones get a bottom tab bar instead of the sidebar. This replaces the "no bottom tab bar" rule in README.md and Navigation.md, for phones only.
- Week view becomes a single day on phones, with a week strip above it. Bookings are drawn to their real length, with the buffer shown in grey. Overlaps sit side by side.
- Every pop-up is a bottom sheet that scrolls inside itself.
- Text fields are at least 16px on touch screens, because Safari zooms the page otherwise.
- Tablets and computers keep the existing layout.

## Consequences
- New screens must be checked at phone size. `npm run test:app` includes an iPhone run.
- Each device still holds its own diary. A phone and an iPad do not share bookings.
