import { useNavigate } from 'react-router-dom'
import { MessageCircle, Phone } from 'lucide-react'
import type { Customer } from '@/types'
import { ResourcePage } from '@/components/common/ResourcePage'
import { Avatar, IconButton } from '@/components/ui'
import { useT } from '@/i18n'
import { portfolioFinance } from '@/services/finance'
import { inr } from '@/utils/format'
import { useScope } from '../scope'
import { addCustomer } from '../forms'

export const dialDigits = (phone: string) => phone.replace(/[^\d+]/g, '')
export const whatsappUrl = (phone: string) => {
  const d = phone.replace(/\D/g, '')
  return `https://wa.me/${d.length === 10 ? `91${d}` : d}`
}

export function ContactButtons({ phone, name }: { phone: string; name: string }) {
  return (
    <span className="flex shrink-0">
      <a href={`tel:${dialDigits(phone)}`} aria-label={`Call ${name}`} className="inline-flex size-11 items-center justify-center rounded-xl text-info hover:bg-surface2"><Phone size={18} /></a>
      <IconButton label={`WhatsApp ${name}`} className="text-success" onClick={() => window.open(whatsappUrl(phone), '_blank', 'noopener,noreferrer')}><MessageCircle size={18} /></IconButton>
    </span>
  )
}

export default function CustomersPage() {
  const t = useT()
  const navigate = useNavigate()
  const { db } = useScope()
  const stats = new Map(db.customers.map((c) => {
    const projects = db.projects.filter((p) => p.customerId === c.id && !p.archived)
    return [c.id, { count: projects.length, ...portfolioFinance(db, projects) }]
  }))
  const of = (c: Customer) => stats.get(c.id)!
  return (
    <ResourcePage<Customer>
      title="Customers"
      rows={db.customers}
      name={(c) => c.name}
      sub={(c) => `${c.code} · ${c.phone}`}
      lead={(c) => <Avatar name={c.name} src={c.photo} />}
      linkTo={(c) => `/engineer/customers/${c.id}`}
      columns={[
        { label: 'City', value: (c) => c.city },
        { label: 'Buildings', value: (c) => of(c).count, kind: 'number' },
        { label: 'Contract value', value: (c) => of(c).contract, kind: 'money' },
        { label: 'Balance', value: (c) => of(c).outstanding, kind: 'money' },
        { label: 'Customer type', value: (c) => c.customerType, detailOnly: true },
        { label: 'District', value: (c) => c.district, detailOnly: true },
        { label: 'Registration date', value: (c) => c.registeredOn, kind: 'date', detailOnly: true },
      ]}
      filters={[
        { label: 'City', get: (c) => c.city },
        { label: 'Customer type', get: (c) => c.customerType },
        { label: 'Balance', get: (c) => (of(c).outstanding > 0 ? 'Has balance' : 'No balance') },
      ]}
      add={{ label: 'Add Customer', onClick: () => addCustomer((id) => navigate(`/engineer/customers/${id}`)) }}
      card={(c) => (
        <div className="card p-3.5">
          <button type="button" className="flex w-full items-center gap-3 text-left" onClick={() => navigate(`/engineer/customers/${c.id}`)}>
            <Avatar name={c.name} src={c.photo} size={46} />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold break-words">{c.name}</span>
              <span className="block text-xs text-muted">{c.city} · {of(c).count} {t('Buildings')}</span>
            </span>
          </button>
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-2">
            <div><p className="text-[11px] text-muted">{t('Balance')}</p><p className="num text-sm font-bold">{inr(of(c).outstanding)}</p></div>
            <ContactButtons phone={c.phone} name={c.name} />
          </div>
        </div>
      )}
    />
  )
}
