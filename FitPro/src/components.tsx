import { useState } from 'react'
import { addMonths, effectiveEnd, membershipInfo, newMembership, todayStr } from './lib'
import { uid, useStore } from './store'
import type { Client } from './types'
import { useDialog } from './dialog'
import { fmtCount, fmtDate, fmtMoney } from './format'

export function MembershipBadge({ client }: { client: Client }) {
  const { db } = useStore()
  const i = membershipInfo(client, db.sessions)
  return <span className={`badge ${i.status}`}>{i.label}{i.debt > 0 && ` · dug ${fmtMoney(i.debt)}`}</span>
}

export function MembershipCard({ client }: { client: Client }) {
  const { db, update } = useStore()
  const [amount, setAmount] = useState('')
  const [price, setPrice] = useState('')
  const [total, setTotal] = useState('10')
  const [pFrom, setPFrom] = useState(todayStr())
  const [pTo, setPTo] = useState(todayStr())
  const [pReason, setPReason] = useState('')
  const { ask, askValue } = useDialog()
  const [pErr, setPErr] = useState('')
  const m = client.membership
  const info = membershipInfo(client, db.sessions)
  const patch = (mm: typeof m) =>
    update(d => ({ ...d, clients: d.clients.map(c => (c.id === client.id ? { ...c, membership: mm } : c)) }))

  if (!m) {
    const create = (type: 'monthly' | 'package') => patch(newMembership(type, Number(price) || 0, Number(total) || 10))
    return (
      <div className="card">
        <p className="muted">Klijent nema članarinu.</p>
        <input inputMode="decimal" placeholder="Cena (din)" value={price} onChange={e => setPrice(e.target.value)} />
        <input inputMode="numeric" placeholder="Broj treninga u paketu" value={total} onChange={e => setTotal(e.target.value)} />
        <button onClick={() => create('monthly')}>Mesečna članarina</button>
        <button onClick={() => create('package')}>Paket treninga</button>
      </div>
    )
  }

  const renew = async () => {
    const v = await askValue('Cena nove članarine', String(m.price))
    if (v === null) return
    const price2 = Number(v.replace(',', '.'))
    if (Number.isNaN(price2)) return
    const today = todayStr()
    const end = effectiveEnd(m)
    const start = m.type === 'monthly' && end > today ? end : today
    patch({ ...m, startDate: start, endDate: addMonths(start, 1), price: price2, payments: [], pauses: [] })
  }
  const pay = (e: React.FormEvent) => {
    e.preventDefault()
    const a = parseFloat(amount.replace(',', '.'))
    if (!a) return
    patch({ ...m, payments: [...m.payments, { id: uid(), date: todayStr(), amount: a, note: '' }] })
    setAmount('')
  }

  const addPause = (e: React.FormEvent) => {
    e.preventDefault()
    if (pTo < pFrom) return setPErr('Kraj pauze je pre početka.')
    setPErr('')
    patch({ ...m, pauses: [...(m.pauses ?? []), { id: uid(), from: pFrom, to: pTo, reason: pReason }] })
    setPReason('')
  }
  return (
    <div className="card">
      <div className="row">
        <strong>{m.type === 'monthly' ? 'Mesečna članarina' : `Paket od ${m.totalSessions} treninga`}</strong>
        <span className={`badge ${info.status}`}>{info.label}</span>
      </div>
      <p className="muted">
        Od {fmtDate(m.startDate)}{m.type === 'monthly' && ` do ${fmtDate(effectiveEnd(m))}`} · odrađeno {fmtCount(info.used, 'trening', 'treninga', 'treninga')}
      </p>
      <p>Cena {fmtMoney(m.price)} · plaćeno {fmtMoney(info.paid)} {info.debt > 0 ? <strong className="error">· dug {fmtMoney(info.debt)}</strong> : <span className="muted">· izmireno</span>}</p>
      <form onSubmit={pay} className="inline">
        <input inputMode="decimal" placeholder="Uplata (din)" value={amount} onChange={e => setAmount(e.target.value)} />
        <button>Evidentiraj uplatu</button>
      </form>
      <ul>{m.payments.map(p => <li key={p.id}>{fmtDate(p.date)}: {fmtMoney(p.amount)}</li>)}</ul>
      <details>
        <summary>Pauza članarine {(m.pauses?.length ?? 0) > 0 && `(${m.pauses!.length})`}</summary>
        <p className="muted small">Za vreme pauze klijent ne može da zakazuje. Mesečnoj članarini se dani pauze dodaju na kraj.</p>
        {(m.pauses ?? []).map(p => (
          <div key={p.id} className="row">{fmtDate(p.from)} – {fmtDate(p.to)} {p.reason && `· ${p.reason}`}
            <button className="ghost" aria-label="Ukloni pauzu" onClick={() => patch({ ...m, pauses: m.pauses!.filter(x => x.id !== p.id) })}>✕</button></div>
        ))}
        <form onSubmit={addPause} className="card">
          <div className="grid2">
            <input type="date" value={pFrom} onChange={e => setPFrom(e.target.value)} />
            <input type="date" value={pTo} onChange={e => setPTo(e.target.value)} />
          </div>
          <input placeholder="Razlog (bolest, put...)" value={pReason} onChange={e => setPReason(e.target.value)} />
          {pErr && <p className="error">{pErr}</p>}
          <button>Dodaj pauzu</button>
        </form>
      </details>
      <button onClick={renew}>Obnovi članarinu</button>
      <button className="ghost" onClick={async () => (await ask('Ukloniti članarinu?')) && patch(undefined)}>Ukloni članarinu</button>
    </div>
  )
}
