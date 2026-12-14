# BuildOne - Implementation Plan

## Architecture
- React 19 + Vite 8 + TypeScript 5.9 + Tailwind CSS 4 (CSS-first `@theme`, no tailwind.config).
- One normalized store (`src/store/db.ts`, Zustand persist -> localStorage). Files/images in IndexedDB.
- Business rules are pure functions in `src/services/`; workflow mutations in `src/store/actions.ts`.
  Totals are always derived, never stored.
- A schema-driven `ResourcePage` (`src/components/common/`) provides list/search/filter/sort/paginate/
  form/detail/archive/export for record modules. Custom screens are written for complex workflows.
- Role scoping in `src/services/permissions.ts`; used by every portal.

## Phases
1. Setup, design tokens, types, store, seed, auth, layouts, routing.
2. Engineer dashboard, buildings, customers, employees, stages.
3. Attendance, payroll, tasks, daily reports.
4. Materials, inventory, suppliers, purchases, equipment.
5. Payments, expenses, finance, quotations, BOQ, change orders.
6. Employee and customer portals.
7. Messages, notifications, documents, approvals, reports, calculators, maintenance, settings.
8. Tamil, PWA/offline, responsive polish.
9. Unit tests, browser tests, build verification, fixes, docs.
