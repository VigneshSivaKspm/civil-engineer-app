# BuildOne — Test report

Date: 14 December 2026.
Environment: Windows 11, Node 24.18.0, npm 11.16.0, Microsoft Edge 159 (headless, driven by Playwright).

## Commands run

| Command | Result |
|---|---|
| `npm install` | Succeeds. npm reports 7 moderate advisories and one package (`core-js`) with an unapproved install script |
| `npm run typecheck` | Passes, no errors |
| `npm run lint` | Passes, no errors or warnings |
| `npm run test` | 4 files, 29 tests, all pass (three consecutive runs). See the note below |
| `npm run build` | Succeeds; service worker precaches 136 files (about 4.3 MB) |
| `npm run dev` | Starts; sign-in and dashboard load without console errors |
| `npm run preview` | Starts; sign-in and dashboard load without console errors |
| `npm run test:e2e` | 35 checks, all pass |

**Note:** in the last full run, 28 of 29 passed: the sign-in component test hit Vitest's 5-second limit on a
slow run while the screen was still loading. Its time limit was raised to 30 seconds (no application code
changed), after which the suite passed three times in a row, about 20 seconds each.

## Unit and component tests (29)

Indian currency formatting and decimal sums; contract value with only approved changes, positive and negative;
partial payments and balances; verification before a payment counts; reversal; duplicate transaction and
milestone prevention; weighted progress; attendance overlaps; salary from approved attendance; advance
recovery; purchase order receipt booking cost once; consumption, wastage, transfers and negative stock;
project visibility per role; customer data restrictions; employee permission presets; demo sign-in; save and
reload; unreadable stored data; backup validation; task, daily-report and complaint workflows; sign-in form
and route protection.

## Browser checks (35)

**Layout (15).** Every screen of all three roles (107 of them, including each building tab) at 320×640,
360×800, 768×1024 and 1366×768. The home and busiest screens (16) at 375×812, 390×844, 412×915, 430×932,
480×900, 600×960, 820×1180, 1024×768, 1280×720, 1440×900 and 1920×1080.
Each screen is checked for sideways page scrolling, for exactly one of bottom navigation or side navigation,
for error screens or unexpected redirects, and for `undefined`, `NaN`, `[object Object]` or `Invalid Date`
in its text.

**Workflows through the interface (15).**

1. Payment request → customer demo payment → engineer verification → receipt PDF
2. Task assigned → employee submits → engineer approves
3. Customer change request → ₹75,000 quotation → approval applied once
4. Material request → approval → purchase order → receipt → stock and cost once → PO PDF
5. Daily update → approval → publication → visible to the customer
6. Check-in and out → attendance approval → payslip → salary payment → payslip PDF
7. Complaint raised → assigned → repaired → verified → closed by the customer
8. Report download as PDF, XLSX and CSV
9. Dark theme and Tamil persist after reload, with no overflow at 360 px on five screens
10. Backup download; invalid import refused without changing data
11. A change in one tab appears in another
12. Family preview hides payments when the permission is off
13. Five-step new building wizard creates 34 stages and 8 milestones
14. Quotation created → PDF → approved → converted to a project once
15. Ctrl+K search

**Forms and actions (2).** 34 "add" buttons across the modules were opened, filled and saved (or opened their
custom screen). About 70 record actions were clicked. This pass shows that the buttons respond without
crashing; it does **not** verify each resulting value. Call and WhatsApp buttons were skipped because they hand
off to another app. No action button was offered by the sampled records on customers, quotations, BOQ,
approvals, the employee's expenses, leave, salary and issues, or the customer's approvals, complaints and
warranty (several of these are covered by the workflows above).

**Offline (2).** After one online visit, with the network off, a visited screen reloads and a screen not yet
visited also opens.

**Console (1).** No page errors or console errors in any of the above.

A sample customer statement PDF was also inspected by eye: A4 layout, rupee symbol, totals, demo watermark and
page number render correctly. Screens were spot-checked from screenshots in light, dark and Tamil.

## Problems found during testing and review, and fixed

- List search ignored each row's subtitle, so a daily report could not be found by its description.
- Tamil labels overflowed the customer's action tiles and clipped in the bottom navigation.
- The company logo and measurement-unit settings were saved but had no effect.
- The employee's expense button was labelled "Add Expense" instead of "Submit Expense".
- Quotation history named a fixed person instead of the signed-in user.
- Customer report view could include delay reasons and engineer remarks.

## Not tested

- Real phones or tablets, touch gestures, on-screen keyboards, safe-area insets.
- Safari, iOS, Firefox. Only Edge was used.
- Installing the app, the update prompt, and the offline indicator.
- Camera, GPS, microphone and voice input; photo or video capture.
- The print dialog, the share sheet, and Tamil PDF output through print.
- Screen readers, a full keyboard-only pass, colour contrast and touch-target measurement.
- A full browser-storage quota, very large data sets, and performance measurement.
- Forgot-password flow, and restoring a valid backup through the interface (validation is unit tested).

## Known issues and limitations

See "Limitations" in `README.md` and the Partial rows in `FEATURE_CHECKLIST.md`.
