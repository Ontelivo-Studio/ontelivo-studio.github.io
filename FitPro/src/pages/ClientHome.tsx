import { useState } from 'react'
import { MembershipBadge } from '../components'
import {
  addDays, attends, cancelSession, daySlots, downloadIcs, fmtDate, hoursUntil, isGroup, joinGroup, leaveGroup,
  membershipInfo, todayStr,
} from '../lib'
import { uid, useStore } from '../store'
import type { Session } from '../types'

export default function ClientHome({ clientId, tab }: { clientId: string; tab: 'home' | 'sessions' }) {
  const { db, update } = useStore()
  const client = db.clients.find(c => c.id === clientId)
  const [date, setDate] = useState(todayStr())
  const [weight, setWeight] = useState('')
  const [msg, setMsg] = useState('')
  if (!client) return <p>Nalog nije pronađen.</p>

  const today = todayStr()
  const byTime = (a: Session, b: Session) => (a.date + a.time).localeCompare(b.date + b.time)
  const upcoming = db.sessions.filter(s => attends(s, clientId) && s.date >= today && s.status !== 'cancelled').sort(byTime)
  const groups = db.sessions.filter(s => isGroup(s) && s.status === 'planned' && s.date >= today).sort(byTime)
  const myWaits = db.waitlist.filter(w => w.clientId === clientId && w.date >= today)
  const info = membershipInfo(client, db.sessions)
  const plans = db.plans.filter(p => client.planIds?.includes(p.id))
  const blocked = info.status === 'paused' || info.status === 'expired'
  const late = (s: Session) => hoursUntil(s) < db.settings.lateHours
  const lateWarn = `Otkazivanje manje od ${db.settings.lateHours}h pre termina - termin se troši iz članarine. Otkazati?`

  const slots = daySlots(db, date)
  const book = (t: string) => {
    const st = db.settings
    update(d => ({ ...d, sessions: [...d.sessions, { id: uid(), clientId, date, time: t, duration: st.slot, note: '',
      status: st.autoConfirm ? 'planned' : 'requested', by: 'client' }] }))
    setMsg(st.autoConfirm ? `Termin ${fmtDate(date)} u ${t} je potvrđen.` : 'Zahtev poslat treneru, čekaj potvrdu.')
  }
  const wait = (t: string) => {
    if (db.waitlist.some(w => w.clientId === clientId && w.date === date && w.time === t)) return setMsg('Već si na listi čekanja za taj termin.')
    update(d => ({ ...d, waitlist: [...d.waitlist, { id: uid(), clientId, date, time: t }] }))
    setMsg(`Na listi si čekanja za ${fmtDate(date)} ${t}. Ako se termin oslobodi, dobijaš ga automatski.`)
  }
  const cancel = (s: Session) => {
    if (isGroup(s)) {
      const l = late(s)
      if (confirm(l ? lateWarn : `Odjaviti se sa „${s.title}"?`)) update(d => leaveGroup(d, s.id, clientId, l))
      return
    }
    const l = s.status === 'planned' && late(s)
    if (confirm(l ? lateWarn : 'Otkazati termin?')) update(d => cancelSession(d, s.id, l).db)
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
        <h2>Termini</h2>
        <div className="card">
          <strong>Zakaži individualni trening</strong>
          <input type="date" min={today} value={date} onChange={e => { setDate(e.target.value); setMsg('') }} />
          {blocked ? <p className="error">{info.status === 'paused' ? `Članarina je pauzirana (${info.label.toLowerCase()}).` : 'Članarina je istekla ili je paket potrošen. Obnovi je kod trenera.'}</p>
            : slots.length === 0 ? <p className="muted">Trener tog dana ne radi.</p> : (
            <>
              <div className="chips">
                {slots.map(({ time, free, taken }) => free
                  ? <button key={time} onClick={() => book(time)}>{time}</button>
                  : taken && attends(taken, clientId) ? null
                  : taken && isGroup(taken) ? null
                  : <button key={time} className="ghost" onClick={() => wait(time)} title="Zauzeto - lista čekanja">⏳ {time}</button>)}
              </div>
              <p className="muted small">⏳ = zauzeto, dodirni za listu čekanja</p>
            </>
          )}
          {msg && <p className="muted">{msg}</p>}
        </div>

        <h3>Grupni treninzi</h3>
        {groups.length === 0 && <p className="muted">Nema zakazanih grupnih treninga.</p>}
        {groups.map(s => {
          const n = s.participants?.length ?? 0, full = n >= (s.capacity ?? 0)
          const inIt = attends(s, clientId), pos = (s.waitlist ?? []).indexOf(clientId)
          return (
            <div key={s.id} className="card row">
              <span><strong>👥 {s.title}</strong><br />
                <span className="muted">{fmtDate(s.date)} {s.time} · {full ? 'popunjeno' : `slobodno ${s.capacity! - n} od ${s.capacity}`}</span>
                {pos >= 0 && <><br /><span className="badge expiring">Lista čekanja: {pos + 1}. mesto</span></>}
                {inIt && <><br /><span className="badge active">Prijavljen/a</span></>}
              </span>
              {inIt || pos >= 0
                ? <button className="ghost" onClick={() => (inIt ? cancel(s) : update(d => leaveGroup(d, s.id, clientId)))}>Odjavi se</button>
                : <button disabled={blocked} onClick={() => update(d => joinGroup(d, s.id, clientId))}>{full ? 'Lista čekanja' : 'Prijavi se'}</button>}
            </div>
          )
        })}

        <h3>Moji termini</h3>
        {upcoming.length === 0 && <p className="muted">Nema predstojećih termina.</p>}
        {upcoming.map(s => (
          <div key={s.id} className="card row">
            <span><strong>{fmtDate(s.date)} {s.time}</strong> <span className="muted">({s.duration} min)</span><br />
              {isGroup(s) && <span className="muted">👥 {s.title}<br /></span>}
              {s.planId && <span className="muted">{db.plans.find(p => p.id === s.planId)?.name}<br /></span>}
              <span className={`badge ${s.status === 'requested' ? 'expiring' : 'active'}`}>{s.status === 'requested' ? 'Čeka potvrdu trenera' : 'Potvrđen'}</span></span>
            <span className="actions">
              {s.status === 'planned' && <button className="ghost" onClick={() => downloadIcs(s, isGroup(s) ? `${s.title} - FitPro` : 'Trening - FitPro')}>📅</button>}
              <button className="ghost" onClick={() => cancel(s)}>Otkaži</button>
            </span>
          </div>
        ))}

        {myWaits.length > 0 && <h3>Lista čekanja</h3>}
        {myWaits.map(w => (
          <div key={w.id} className="card row">
            <span>{fmtDate(w.date)} {w.time}<br /><span className="muted small">Dobijaš termin ako se oslobodi</span></span>
            <button className="ghost" onClick={() => update(d => ({ ...d, waitlist: d.waitlist.filter(x => x.id !== w.id) }))}>Ukloni</button>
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
        <p>{next ? `${fmtDate(next.date)} u ${next.time}${isGroup(next) ? ` · ${next.title}` : ''}` : 'Nema zakazanog termina'}</p>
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
