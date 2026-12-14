import { useState } from 'react'
import { Check, Copy, HandCoins, Wallet, X } from 'lucide-react'
import type { Expense } from '@/types'
import { ResourcePage } from '@/components/common/ResourcePage'
import { editAction } from '@/components/common/crud'
import { Button, Card, StatCard, Section } from '@/components/ui'
import { FileList } from '@/components/ui/fields'
import { askConfirm, openForm, run } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { useDb } from '@/store/db'
import { decideExpense, nextNumber, reimburseExpense } from '@/store/actions'
import { cashBook, sumBy } from '@/services/finance'
import { inr, monthKey, today } from '@/utils/format'
import { useScope, type PageProps } from '../scope'
import { addExpense, expenseFields } from '../forms'
import { ExpenseCategoryChart } from './charts'

export default function ExpensesPage({ projectId }: PageProps) {
  const t = useT()
  const { db, user, eng, ids, projectName } = useScope(projectId)
  const [showChart, setShowChart] = useState(false)
  const rows = db.expenses
    .filter((e) => (projectId ? e.projectId === projectId : eng ? true : e.submittedBy === user.employeeId))
    .sort((a, b) => b.date.localeCompare(a.date))
  const approved = rows.filter((e) => e.status === 'Approved')
  const petty = cashBook(db).petty
  const recurringDue = db.expenses.filter((e) => e.recurring && e.recurring !== 'None' && e.status !== 'Rejected')

  const topUp = () =>
    openForm({
      title: 'Petty cash top-up', fields: [{ name: 'amount', label: 'Amount (₹)', type: 'money', required: true, min: 1 }, { name: 'note', label: 'Note', required: true, full: true }], success: 'Petty cash updated',
      onSubmit: (v) => { useDb.getState().add('cashEntries', { account: 'Petty Cash', type: 'In', date: today(), amount: Number(v.amount), note: String(v.note) }) },
    })
  const repeat = (e: Expense) => {
    const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = e
    useDb.getState().add('expenses', { ...rest, code: nextNumber('expenses', 'code', 'EXP'), date: today(), status: 'Draft', invoiceNo: '', refType: undefined, refId: undefined, bill: [] })
  }

  return (
    <ResourcePage<Expense>
      embedded={!!projectId}
      title={eng ? 'Expenses' : 'Expense Submission'}
      rows={rows}
      name={(e) => e.title}
      sub={(e) => `${e.code} · ${projectName(e.projectId)}`}
      status={(e) => e.status}
      tabs={['Draft', 'Pending', 'Approved', 'Rejected']}
      header={
        !projectId && eng ? (
          <div className="mb-3 space-y-2">
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              <StatCard label="Today" value={inr(sumBy(approved.filter((e) => e.date === today()), (e) => e.amount), true)} />
              <StatCard label="This month" value={inr(sumBy(approved.filter((e) => monthKey(e.date) === monthKey(today())), (e) => e.amount), true)} />
              <StatCard label="Awaiting approval" tone="amber" value={rows.filter((e) => e.status === 'Pending').length} />
              <StatCard label="Petty cash balance" tone="green" value={inr(petty)} />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={topUp}><Wallet size={15} />{t('Petty cash top-up')}</Button>
              <Button size="sm" aria-expanded={showChart} onClick={() => setShowChart(!showChart)}>{t('Expense categories')}</Button>
              {recurringDue.length > 0 && <Button size="sm" onClick={() => askConfirm({ title: 'Create repeat entries?', body: `${recurringDue.length} recurring expense template(s) will be copied as drafts dated today.`, success: 'Drafts created', onConfirm: () => recurringDue.forEach(repeat) })}><Copy size={15} />{t('Recurring')} ({recurringDue.length})</Button>}
            </div>
            {showChart && <Section title="Expense categories"><ExpenseCategoryChart db={db} ids={ids} /></Section>}
          </div>
        ) : !projectId ? <Card className="mb-3 text-sm text-muted">{t('Expenses you paid yourself are reimbursed after approval.')}</Card> : undefined
      }
      columns={[
        { label: 'Date', value: (e) => e.date, kind: 'date' },
        { label: 'Category', value: (e) => e.category },
        { label: 'Paid to', value: (e) => e.paidTo },
        { label: 'Mode', value: (e) => e.mode },
        { label: 'Status', value: (e) => e.status, kind: 'status' },
        { label: 'Amount', value: (e) => e.amount, kind: 'money' },
        { label: 'Paid by', value: (e) => e.paidBy, detailOnly: true },
        { label: 'Invoice number', value: (e) => e.invoiceNo || '—', detailOnly: true },
        { label: 'Tax amount', value: (e) => e.taxAmount, kind: 'money', detailOnly: true },
        { label: 'Notes', value: (e) => e.notes || '—', detailOnly: true },
        { label: 'Reimbursement', value: (e) => (!e.reimbursable ? 'Not applicable' : e.reimbursedAt ? 'Paid' : 'Pending'), detailOnly: true },
      ]}
      filters={[{ label: 'Category', get: (e) => e.category }, ...(projectId ? [] : [{ label: 'Building', get: (e: Expense) => projectName(e.projectId) }]), { label: 'Mode', get: (e) => e.mode }]}
      dateOf={(e) => e.date}
      add={{ label: eng ? 'Add Expense' : 'Submit Expense', onClick: () => addExpense(projectId) }}
      actions={eng ? [
        { label: 'Approve', icon: <Check size={15} />, variant: 'success', show: (e) => e.status === 'Pending' || e.status === 'Draft', onClick: (e) => void run(() => decideExpense(e.id, true), 'Expense approved') },
        { label: 'Reject', icon: <X size={15} />, show: (e) => e.status === 'Pending', onClick: (e) => void run(() => decideExpense(e.id, false), 'Expense rejected') },
        { label: 'Reimburse', icon: <HandCoins size={15} />, variant: 'primary', show: (e) => !!e.reimbursable && !e.reimbursedAt && e.status === 'Approved', onClick: (e) => void run(() => reimburseExpense(e.id), 'Reimbursement recorded') },
        editAction('expenses', { title: 'Edit draft expense', fields: expenseFields(projectId), show: (e) => e.status === 'Draft' }),
      ] : undefined}
      detail={(e) => <FileList files={e.bill} />}
    />
  )
}
