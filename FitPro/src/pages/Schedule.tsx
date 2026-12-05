import { useState } from 'react'
import { uid, useStore } from '../store'
import { addDays, findConflict, fmtDate, freeSlots, membershipInfo, todayStr, weekDays } from '../lib'
import type { Session, SessionStatus } from '../types'

export default function Schedule() {
  const { db, update } = useStore()
  const [clientId, setClientId] = useState('')
  const [date, setDate] = useState(todayStr())
  const [time, setTime] = useState('10:00')
  const [duration, setDuration] = useState(db.settings.slot)
  const [weeks, setWeeks] = useState(1)
  const [planId, setPlanId] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [offset, setOffset] = useState(0)

  const client = db.clients.find(c => c.id === clientId)
  const info = client && membershipInfo(client, db.sessions)

  const add = (e: React.FormEvent) => {
    e.preventDefault()
    if (!clientId) return setError('Izaberi klijenta.')
    const created: Session[] = []
    const all = [...db.sessions]
    for (let i = 0; i < weeks; i++) {
      const cand = { date: addDays(date, 7 * i), time, duration }
      const clash = findConflict(all, cand)
      if (clash) {
        const who = db.clients.find(c => c.id === clash.clientId)?.name ?? '?'
        return setError(`${fmtDate(cand.date)} ${time} se preklapa sa terminom: ${who} (${clash.time}, ${clash.duration} min).`)
      }
      const s: Session = { id: uid(), clientId, ...cand, note, status: 'planned', by: 'trainer', planId: planId || undefined }
      all.push(s); created.push(s)
    }
    update(d => ({ ...d, sessions: [...d.sessions, ...created] }))
    setError(''); setNote('')
  }

  const setStatus = (id: string, status: SessionStatus) => {
    const s = db.sessions.find(x => x.id === id)!
    if (status === 'planned' && s.status !== 'planned') {
      const clash = findConflict(db.sessions.filter(x => x.id !== id), s)
      if (clash) return setError(`Preklapa se sa terminom u ${clash.time} (${db.clients.find(c => c.id === clash.clientId)?.name}).`)
    }
    setError('')
    update(d => ({ ...d, sessions: d.sessions.map(x => (x.id === id ? { ...x, status } : x)) }))
  }
  const del = (id: string) => update(d => ({ ...d, sessions: d.sessions.filter(s => s.id !== id) }))

  const today = todayStr()
  const days = weekDays(offset)
  const pending = db.sessions.filter(s => s.status === 'requested').length
  const weekCount = db.sessions.filter(s => days.includes(s.date) && s.status === 'planned').length

  return (
    <>
      <h2>Termini</h2>
      <form onSubmit={add} className="card">
        <select value={clientId} onChange={e => setClientId(e.target.value)}>
          <option value="">Izaberi klijenta</option>
          {db.clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {info && info.status !== 'active' && <p className={`badge ${info.status}`}>⚠ Članarina: {info.label}</p>}
        <div className="grid2">
          <input type="date" value={date} onChange={e => setDate(e.target.value)} />
          <input type="time" value={time} onChange={e => setTime(e.target.value)} />
          <select value={duration} onChange={e => setDuration(Number(e.target.value))}>
            {[30, 45, 60, 90].map(d => <option key={d} value={d}>{d} min</option>)}
          </select>
          <select value={weeks} onChange={e => setWeeks(Number(e.target.value))}>
            <option value={1}>Jednokratno</option>
            {[2, 4, 8, 12].map(w => <option key={w} value={w}>Nedeljno × {w}</option>)}
          </select>
        </div>
        <select value={planId} onChange={e => setPlanId(e.target.value)}>
          <option value="">Plan treninga (opciono)</option>
          {db.plans.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <input placeholder="Beleška" value={note} onChange={e => setNote(e.target.value)} />
        {error && <p className="error">{error}</p>}
        <button>Zakaži</button>
      </form>

      {pending > 0 && <p className="badge expiring">{pending} zahtev(a) čeka potvrdu</p>}
      <div className="row weeknav">
        <button className="ghost" onClick={() => setOffset(offset - 1)}>←</button>
        <span>{offset === 0 ? 'Ova nedelja' : `${fmtDate(days[0])} – ${fmtDate(days[6])}`} <span className="muted">· {weekCount} termina</span></span>
        <button className="ghost" onClick={() => setOffset(offset + 1)}>→</button>
      </div>
      {days.map(day => {
        const list = db.sessions.filter(s => s.date === day).sort((a, b) => a.time.localeCompare(b.time))
        const free = day >= today ? freeSlots(db, day).length : 0
        return (
          <section key={day} className={day === today ? 'today' : ''}>
            <h3>{fmtDate(day)}{day === today && ' — danas'} <span className="muted small">{free > 0 ? `${free} slobodnih` : db.settings.blocked.includes(day) ? 'slobodan dan' : ''}</span></h3>
            {list.length === 0 && <p className="muted small">Nema termina.</p>}
            {list.map(s => {
              const c = db.clients.find(x => x.id === s.clientId)
              const plan = db.plans.find(p => p.id === s.planId)
              return (
                <div key={s.id} className={`card row ${s.status}`}>
                  <span>
                    <strong>{s.time}</strong> · {c?.name ?? '?'} <span className="muted">({s.duration} min)</span><br />
                    <span className="muted">{plan && `${plan.name} · `}{s.note} {s.status === 'requested' && '— zahtev klijenta'}{s.status === 'cancelled' && (s.late ? '— kasno otkazan (troši se)' : '— otkazan')}</span>
                  </span>
                  <span className="actions">
                    {s.status === 'requested' ? (
                      <>
                        <button onClick={() => setStatus(s.id, 'planned')}>Potvrdi</button>
                        <button className="ghost" onClick={() => setStatus(s.id, 'cancelled')}>Odbij</button>
                      </>
                    ) : s.status === 'planned' ? (
                      <>
                        <button onClick={() => setStatus(s.id, 'done')}>✓</button>
                        <button className="ghost" onClick={() => setStatus(s.id, 'cancelled')}>Otkaži</button>
                      </>
                    ) : (
                      <button className="ghost" onClick={() => setStatus(s.id, 'planned')}>Vrati</button>
                    )}
                    <button className="danger" onClick={() => del(s.id)}>✕</button>
                  </span>
                </div>
              )
            })}
          </section>
        )
      })}
    </>
  )
}
