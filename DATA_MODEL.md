# BuildOne - Data Model

All records extend `Base { id, companyId, createdAt, updatedAt, createdBy, archived? }`.
Source of truth for types: `src/types/index.ts`. Persisted under `localStorage["buildone.db"]` (versioned).

## Collections and relations
- users -> employees (employeeId) | customers (customerId)
- customers 1-n projects
- projects 1-n stages, milestones, tasks, attendance, stockTx, stockItems, purchaseOrders, expenses,
  paymentRequests, payments, changeOrders, dailyReports, gallery, documents, approvals, inspections,
  complaints, siteVisits, maintenance, boqs, handovers
- employees 1-n attendance, payrolls, salaryPayments, advances, leaves, tasks
- suppliers 1-n purchaseOrders, supplierPayments, supplierQuotes
- purchaseOrders 1-n goodsReceipts -> stockTx + one credit expense (cost recorded once)
- conversations 1-n messages; users 1-n notifications

## Derived values (never stored)
| Value | Rule |
|---|---|
| Revised contract | original + approved change orders (signed) |
| Customer balance | revised contract - confirmed payments (negative = credit) |
| Request status | from confirmed/pending payments and due date |
| Project cost | approved expenses + approved-attendance labour accrual (salary payments are cash only) |
| Cash balance | opening cash + confirmed receipts - cash expenses - supplier, salary, advance payments |
| Progress | sum(stage weight x completion)/100; customer sees published completion |
| Stock | opening + receipts + transfer in + returns + customer supplied - consumption - transfer out - wastage - damaged - supplier returns. Issue is tracked separately and does not deduct |
| PO received qty | sum of goods receipts |
| Salary outstanding | net payable - salary payments |
| Advance balance | advance - recoveries recorded in payrolls |

Money is stored in rupees with at most 2 decimals and summed in integer paise (`services/finance.ts`).
