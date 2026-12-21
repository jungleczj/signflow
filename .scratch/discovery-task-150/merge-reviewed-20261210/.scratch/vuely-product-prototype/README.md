# Vuely-first SignFlow product prototype

Status: `IN_REVIEW`

## Runnable routes

- `/dashboard`
- `/opportunities`
- `/projects`
- `/projects/new`
- `/projects/[projectId]?stage=details|survey|mockups|proposal|handoff`
- `/artwork`
- `/proposal-templates`
- `/settings?tab=organization|preferences|survey|sign-codes|diagrams|pricing|billing|account`

The shared shell includes desktop/tablet navigation, mobile bottom navigation, Light/Dark/System preference, and the interactive Feedback dialog. `/` remains the frozen landing page.

Tenant data remains fail-closed. When there is no authenticated workspace the prototype shows honest permission and empty states rather than importing review fixtures or third-party customer assets into runtime code.

## Verification recorded 2026-09-26

- App component/model tests: `67/67`
- Focused prototype/model tests: `20/20`
- TypeScript: exit `0`
- ESLint: exit `0`
- Next.js production build: exit `0`; all prototype routes emitted
- Playwright five-viewport prototype suite: `1/1`, covering `1440×900`, `1280×720`, `768×1024`, `390×844`, `360×800`
- Horizontal overflow: `0` at all checked routes/viewports
- Browser console/page errors: `0`
- Feedback dialog close restores focus to its trigger

Screenshots in this directory are generated from the running local application. They contain no presenter portrait, recorder toolbar, Loom player controls, browser chrome, or copied customer artwork.
