import { useState } from 'react'
import { addMonths, membershipInfo, newMembership, todayStr } from './lib'
import { uid, useStore } from './store'
import type { Client } from './types'

export function MembershipBadge({ client }: { client: Client }) {
  const { db } = useStore()
  const i = membershipInfo(client, db.sessions)
  return <span className={`badge ${i.status}`}>{i.label}{i.debt > 0 && ` · dug ${i.debt}`}</span>
}

export function MembershipCard({ client }: { client: Client }) {
  const { db, update } = useStore()
  const [amount, setAmount] = useState('')
  const [price, setPrice] = useState('')
  const [total, setTotal] = useState('10')
  const m = client.membership
  const info = membershipInfo(client, db.sessions)
  const patch = (mm: typeof m) =>
    update(d => ({ ...d, clients: d.clients.map(c => (c.id === client.id ? { ...c, membership: mm } : c)) }))

  if (!m) {
    const create = (type: 'monthly' | 'package') => patch(newMembership(type, Number(price) || 0, Number(total) || 10))
    return (
      <div className="card">
        <p className="muted">Klijent nema članarinu.</p>
        <input inputMode="decimal" placeholder="Cena" value={price} onChange={e => setPrice(e.target.value)} />
        <input inputMode="numeric" placeholder="Broj termina u paketu" value={total} onChange={e => setTotal(e.target.value)} />
        <button onClick={() => create('monthly')}>Mesečna članarina</button>
        <button onClick={() => create('package')}>Paket termina</button>
      </div>
    )
  }

  const renew = () => {
    const price2 = Number(prompt('Cena nove članarine', String(m.price)) ?? NaN)
    if (Number.isNaN(price2)) return
    const today = todayStr()
    const start = m.type === 'monthly' && m.endDate > today ? m.endDate : today
    patch({ ...m, startDate: start, endDate: addMonths(start, 1), price: price2, payments: [] })
  }
  const pay = (e: React.FormEvent) => {
    e.preventDefault()
    const a = parseFloat(amount.replace(',', '.'))
    if (!a) return
    patch({ ...m, payments: [...m.payments, { id: uid(), date: todayStr(), amount: a, note: '' }] })
    setAmount('')
  }

  return (
    <div className="card">
      <div className="row">
        <strong>{m.type === 'monthly' ? 'Mesečna članarina' : `Paket (${m.totalSessions} termina)`}</strong>
        <span className={`badge ${info.status}`}>{info.label}</span>
      </div>
      <p className="muted">
        Od {m.startDate}{m.type === 'monthly' && ` do ${m.endDate}`} · odrađeno termina: {info.used}
      </p>
      <p>Cena {m.price} · plaćeno {info.paid} {info.debt > 0 ? <strong className="error">· dug {info.debt}</strong> : '✓'}</p>
      <form onSubmit={pay} className="inline">
        <input inputMode="decimal" placeholder="Uplata" value={amount} onChange={e => setAmount(e.target.value)} />
        <button>Evidentiraj uplatu</button>
      </form>
      <ul>{m.payments.map(p => <li key={p.id}>{p.date}: {p.amount}</li>)}</ul>
      <button onClick={renew}>Obnovi članarinu</button>
      <button className="ghost" onClick={() => confirm('Ukloniti članarinu?') && patch(undefined)}>Ukloni članarinu</button>
    </div>
  )
}
