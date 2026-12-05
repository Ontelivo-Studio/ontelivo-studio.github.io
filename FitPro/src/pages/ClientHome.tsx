import { useState } from 'react'
import { MembershipBadge } from '../components'
import { findConflict, fmtDate, membershipInfo, todayStr } from '../lib'
import { uid, useStore } from '../store'

export default function ClientHome({ clientId, tab }: { clientId: string; tab: 'home' | 'sessions' }) {
  const { db, update } = useStore()
  const client = db.clients.find(c => c.id === clientId)
  const [date, setDate] = useState(todayStr())
  const [time, setTime] = useState('18:00')
  const [weight, setWeight] = useState('')
  const [msg, setMsg] = useState('')
  if (!client) return <p>Nalog nije pronađen.</p>

  const today = todayStr()
  const mine = db.sessions.filter(s => s.clientId === clientId).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  const upcoming = mine.filter(s => s.date >= today && s.status !== 'cancelled')
  const info = membershipInfo(client, db.sessions)
  const plans = db.plans.filter(p => client.planIds?.includes(p.id))

  const request = (e: React.FormEvent) => {
    e.preventDefault()
    if (date < today) return setMsg('Datum je u prošlosti.')
    if (findConflict(db.sessions, { date, time, duration: 60 })) return setMsg('Taj termin je zauzet, probaj drugo vreme.')
    update(d => ({ ...d, sessions: [...d.sessions, { id: uid(), clientId, date, time, duration: 60, note: '', status: 'requested', by: 'client' }] }))
    setMsg('Zahtev poslat treneru.')
  }
  const cancel = (id: string) => confirm('Otkazati termin?') &&
    update(d => ({ ...d, sessions: d.sessions.map(s => (s.id === id ? { ...s, status: 'cancelled' } : s)) }))
  const addWeight = (e: React.FormEvent) => {
    e.preventDefault()
    const w = parseFloat(weight.replace(',', '.'))
    if (!w) return
    update(d => ({ ...d, clients: d.clients.map(c => (c.id === clientId ? { ...c, measurements: [...c.measurements, { date: today, weightKg: w }] } : c)) }))
    setWeight('')
  }

  if (tab === 'sessions') {
    return (
      <>
        <h2>Moji termini</h2>
        <form onSubmit={request} className="card">
          <strong>Zatraži termin</strong>
          <div className="grid2">
            <input type="date" value={date} onChange={e => setDate(e.target.value)} />
            <input type="time" value={time} onChange={e => setTime(e.target.value)} />
          </div>
          {msg && <p className="muted">{msg}</p>}
          <button>Pošalji zahtev</button>
        </form>
        {upcoming.length === 0 && <p className="muted">Nema predstojećih termina.</p>}
        {upcoming.map(s => (
          <div key={s.id} className="card row">
            <span><strong>{fmtDate(s.date)} {s.time}</strong> <span className="muted">({s.duration} min)</span><br />
              <span className={`badge ${s.status === 'requested' ? 'expiring' : 'active'}`}>{s.status === 'requested' ? 'Čeka potvrdu trenera' : 'Potvrđen'}</span></span>
            {s.status !== 'done' && <button className="ghost" onClick={() => cancel(s.id)}>Otkaži</button>}
          </div>
        ))}
      </>
    )
  }

  const next = upcoming.find(s => s.status === 'planned')
  const last = client.measurements.at(-1)
  return (
    <>
      <h2>Zdravo, {client.name.split(' ')[0]}</h2>
      {client.goal && <p className="muted">Cilj: {client.goal}</p>}
      <div className="card">
        <strong>Sledeći trening</strong>
        <p>{next ? `${fmtDate(next.date)} u ${next.time}` : 'Nema zakazanog termina'}</p>
      </div>
      <div className="card">
        <div className="row"><strong>Članarina</strong><MembershipBadge client={client} /></div>
        {client.membership?.type === 'package' && <p className="muted">Iskorišćeno {info.used} od {client.membership.totalSessions} termina</p>}
        {info.debt > 0 && <p className="error">Dugujete {info.debt}</p>}
      </div>
      <h3>Moji planovi</h3>
      {plans.length === 0 && <p className="muted">Trener još nije dodelio plan.</p>}
      {plans.map(p => (
        <div key={p.id} className="card">
          <strong>{p.name}</strong>
          <ul>{p.exercises.map((e, i) => <li key={i}>{e.name}: {e.sets} × {e.reps}</li>)}</ul>
        </div>
      ))}
      <h3>Težina</h3>
      <form onSubmit={addWeight} className="card">
        <p className="muted">{last ? `Poslednje merenje: ${last.weightKg} kg (${last.date})` : 'Nema merenja.'}</p>
        <input inputMode="decimal" placeholder="Nova težina (kg)" value={weight} onChange={e => setWeight(e.target.value)} />
        <button>Sačuvaj</button>
      </form>
    </>
  )
}
