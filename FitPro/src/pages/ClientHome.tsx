import { useState } from 'react'
import { MembershipBadge } from '../components'
import { addDays, downloadIcs, fmtDate, freeSlots, hoursUntil, membershipInfo, todayStr } from '../lib'
import { uid, useStore } from '../store'

export default function ClientHome({ clientId, tab }: { clientId: string; tab: 'home' | 'sessions' }) {
  const { db, update } = useStore()
  const client = db.clients.find(c => c.id === clientId)
  const [date, setDate] = useState(todayStr())
  const [weight, setWeight] = useState('')
  const [msg, setMsg] = useState('')
  if (!client) return <p>Nalog nije pronađen.</p>

  const today = todayStr()
  const mine = db.sessions.filter(s => s.clientId === clientId).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  const upcoming = mine.filter(s => s.date >= today && s.status !== 'cancelled')
  const info = membershipInfo(client, db.sessions)
  const plans = db.plans.filter(p => client.planIds?.includes(p.id))

  const slots = freeSlots(db, date)
  const book = (t: string) => {
    const st = db.settings
    update(d => ({ ...d, sessions: [...d.sessions, { id: uid(), clientId, date, time: t, duration: st.slot, note: '',
      status: st.autoConfirm ? 'planned' : 'requested', by: 'client' }] }))
    setMsg(st.autoConfirm ? `Termin ${fmtDate(date)} u ${t} je potvrđen.` : 'Zahtev poslat treneru, čekaj potvrdu.')
  }
  const cancel = (id: string) => {
    const s = db.sessions.find(x => x.id === id)!
    const late = s.status === 'planned' && hoursUntil(s) < db.settings.lateHours
    const warn = late ? `Otkazivanje manje od ${db.settings.lateHours}h pre termina - termin se troši iz članarine. Otkazati?` : 'Otkazati termin?'
    if (confirm(warn)) update(d => ({ ...d, sessions: d.sessions.map(x => (x.id === id ? { ...x, status: 'cancelled', late } : x)) }))
  }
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
        <div className="card">
          <strong>Zakaži termin</strong>
          <input type="date" min={today} value={date} onChange={e => { setDate(e.target.value); setMsg('') }} />
          {info.status === 'expired' && <p className="error">Članarina je istekla ili je paket potrošen. Obnovi je kod trenera.</p>}
          {slots.length === 0 ? <p className="muted">Nema slobodnih termina tog dana.</p> : (
            <div className="chips">{slots.map(t => <button key={t} onClick={() => book(t)}>{t}</button>)}</div>
          )}
          {msg && <p className="muted">{msg}</p>}
        </div>
        {upcoming.length === 0 && <p className="muted">Nema predstojećih termina.</p>}
        {upcoming.map(s => (
          <div key={s.id} className="card row">
            <span><strong>{fmtDate(s.date)} {s.time}</strong> <span className="muted">({s.duration} min)</span><br />
              {s.planId && <span className="muted">{db.plans.find(p => p.id === s.planId)?.name}<br /></span>}
              <span className={`badge ${s.status === 'requested' ? 'expiring' : 'active'}`}>{s.status === 'requested' ? 'Čeka potvrdu trenera' : 'Potvrđen'}</span></span>
            <span className="actions">{s.status === 'planned' && <button className="ghost" onClick={() => downloadIcs(s, 'Trening - FitPro')}>📅</button>}<button className="ghost" onClick={() => cancel(s.id)}>Otkaži</button></span>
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
      {next && next.date <= addDays(today, 1) && (
        <p className="badge expiring">🔔 Trening {next.date === today ? 'danas' : 'sutra'} u {next.time}</p>
      )}
      <div className="card">
        <strong>Sledeći trening</strong>
        <p>{next ? `${fmtDate(next.date)} u ${next.time}` : 'Nema zakazanog termina'}</p>
        {next?.planId && <p className="muted">Plan: {db.plans.find(p => p.id === next.planId)?.name}</p>}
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
