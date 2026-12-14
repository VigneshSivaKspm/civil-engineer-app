# Feature checklist

**Status:** Done = implemented · Partial = implemented with a stated gap · Not done.

**Checked by** (what was actually run; see `TEST_REPORT.md`):

- **U** unit or component test
- **W** browser workflow that asserts the outcome
- **F** browser pass that submitted the screen's "add" form or clicked its record actions, without asserting every outcome
- **R** the screen was rendered in the browser and checked for errors and overflow only
- **—** not exercised

## Foundation

| Feature | Status | Checked |
|---|---|---|
| React, Vite, TypeScript, Tailwind, Router, Zustand, React Hook Form, Zod | Done | U, W |
| Local persistence, seeded demo data, no reset on refresh | Done | U, W |
| Corrupt stored data is kept aside and demo data loaded | Done | U |
| Storage-full warning | Done | — |
| Two tabs stay in sync | Done | W |
| Login, validation, demo account buttons, route protection, unauthorized page | Done | U, W |
| Forgot-password demo, remember me, show/hide password | Done | — |
| Switch demo account, logout | Done | R |
| Error boundary, route error screen, 404 | Done | — |

## Layout and design

| Feature | Status | Checked |
|---|---|---|
| Mobile bottom navigation, central Add sheet, back button, full-screen forms | Done | R |
| Tablet rail, collapsible desktop sidebar with groups and screen search | Done | R |
| Tables become cards on small screens; sort, filter, pagination | Done | R |
| Widths 320 to 1920 px without sideways scrolling | Done | R (all screens at 320, 360, 768, 1366; key screens at the others) |
| Light, dark and system themes | Done | W (dark) |
| Global search with Ctrl+K | Done | W |
| Breadcrumbs | Partial: list and detail screens that pass a trail, not every screen | R |
| Animations (CSS and a Motion route fade, reduced motion respected) | Done | R |
| Accessibility: labels, focus styles, Radix dialogs | Done | — (no audit) |
| English and Tamil | Partial: roughly half of the interface phrases are translated | W |

## Engineer portal

| Feature | Status | Checked |
|---|---|---|
| Dashboard: financial card, stats, charts, today's operations, activity | Done | R |
| Customers and detail tabs | Done | F |
| Buildings: search, filters, grid/list, detail with all sections | Done | R |
| 5-step new building wizard | Done | W |
| 34 weighted stages: edit, reorder, weights, verify, publish | Done | U (progress, publish), R |
| Employees: directory, assignment, increments, history, permission presets | Done | F, U (permissions) |
| Attendance: check-in/out, bulk, approval, overlap rules | Done | U, W |
| GPS / selfie / QR check-in (demonstrations) | Done | — |
| Payroll: salary types, advances, partial payment, payslip PDF | Done | U, W |
| Leave | Done | F |
| Tasks: list, board, calendar, review workflow | Done | U, W (list) |
| Task reminders | Partial: date is stored and shown, no alert | — |
| Daily reports: submit, approve, publish, PDF | Done | U, W |
| Gallery: albums, viewer, before/after, slideshow, uploads | Done | F (upload) |
| Inspections, safety | Done | F |
| Material requests, purchase orders, partial receipt, PO PDF | Done | U, W |
| Stock per site: movements, transfers, negative-stock protection | Done | U, F |
| Suppliers and quotation comparison | Done | F |
| Equipment, subcontractors, leads | Done | F |
| Payment requests, verification, reversal, receipts, milestones | Done | U, W |
| Expenses: approval, reimbursement, petty cash, recurring, duplicate invoice warning | Done | F |
| Accounts and budget | Done | F (cash entry), R |
| Quotations: create, PDF, approve, convert to project | Done | W |
| Quotations: line items, revisions, duplicate | Done | R |
| BOQ | Done | F |
| Change orders (only approved ones change the contract) | Done | U, W |
| Design approvals with history | Done | F |
| Documents with versions and visibility | Done | F |
| Complaints | Done | U, W |
| Site visits, handover, maintenance and warranty | Done | F |
| Calendar: month, week, agenda | Done | F (add event) |
| Messages | Done | F (new conversation) |
| Notification centre and preferences | Done | R |
| 15 calculators with history and export | Done | R |
| Smart Assistant (local commands) | Done | R |
| Voice input | Done (depends on the browser) | — |
| Reports centre: PDF, XLSX, CSV | Done | W (one report) |
| Print and Share | Done | — |
| Settings: company, app, employee, project | Done | R, W (theme, language) |
| Backup, validated import, reset | Done | U, W (export and refused import) |

## Employee portal

| Feature | Status | Checked |
|---|---|---|
| Home, check-in card, own buildings and tasks | Done | W |
| Updates, materials, issues | Done | W |
| Expenses, leave, advances, safety | Done | F |
| Salary and payslips (own only) | Done | W |
| Receiving materials when permitted | Done | — |

## Customer portal

| Feature | Status | Checked |
|---|---|---|
| Home with published progress and financial summary | Done | W |
| Buildings, live progress, daily updates | Done | W (updates), R |
| Payments: demo payment with proof, receipts, statement, clarification | Done | W (payment, receipt); clarification — |
| Materials used (no supplier names or prices) | Done | R |
| Design approvals, change requests | Done | W (change), F |
| Complaints with reopen and confirm | Done | W |
| Site visit booking, reschedule, cancel | Done | F |
| Documents shared with the owner | Done | R |
| Family access | Partial: preview only, no separate sign-in; payment amounts are hidden on home, payments, change orders, handover and service screens, not inside documents or notifications | W |
| Warranty and service | Done | F |
| No profit, payroll, other customers or supplier prices | Done | U (data view) |

## PWA

| Feature | Status | Checked |
|---|---|---|
| Manifest, icons, service worker, offline use after first load | Done | W (offline) |
| Offline indicator | Done | — |
| Install button and guidance, update prompt | Done | — |
| Installation on a real phone | — | Not tried |
