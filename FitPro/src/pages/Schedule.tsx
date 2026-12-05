import { useState } from 'react'
import { useDialog } from '../dialog'
import { fmtCount, fmtDate, fmtDay, fmtDayLong } from '../format'
import { uid, useStore } from '../store'
import { addDays, cancelSession, findConflict, freeSlots, isGroup, membershipInfo, todayStr, weekDays } from '../lib'
import type { Session, SessionStatus } from '../types'
import { Icon } from '../ui'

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
  const [group, setGroup] = useState(false)
  const [title, setTitle] = useState('')
  const [capacity, setCapacity] = useState(6)
  const { ask } = useDialog()
  const name = (id: string) => db.clients.find(c => c.id === id)?.name ?? '?'

  const client = db.clients.find(c => c.id === clientId)
  const info = client && membershipInfo(client, db.sessions)

  const add = (e: React.FormEvent) => {
    e.preventDefault()
    if (!group && !clientId) return setError('Izaberi klijenta.')
    if (group && !title.trim()) return setError('Upiši naziv grupnog treninga.')
    const created: Session[] = []
    const all = [...db.sessions]
    for (let i = 0; i < weeks; i++) {
      const cand = { date: addDays(date, 7 * i), time, duration }
      const clash = findConflict(all, cand)
      if (clash) {
        const who = isGroup(clash) ? clash.title : name(clash.clientId)
        return setError(`${fmtDay(cand.date)} u ${time} se preklapa sa: ${who} (${clash.time}, ${clash.duration} min).`)
      }
      const s: Session = { id: uid(), clientId: group ? '' : clientId, ...cand, note, status: 'planned', by: 'trainer', planId: planId || undefined,
        ...(group ? { title: title.trim(), capacity, participants: [], waitlist: [] } : {}) }
      all.push(s); created.push(s)
    }
    update(d => ({ ...d, sessions: [...d.sessions, ...created] }))
    setError(''); setNote('')
  }

  const setStatus = (id: string, status: SessionStatus) => {
    const s = db.sessions.find(x => x.id === id)!
    if (status === 'planned' && s.status !== 'planned') {
      const clash = findConflict(db.sessions.filter(x => x.id !== id), s)
      if (clash) return setError(`Preklapa se sa terminom u ${clash.time} (${isGroup(clash) ? clash.title : name(clash.clientId)}).`)
    }
    setError('')
    if (status === 'cancelled' && !isGroup(s)) {
      const r = cancelSession(db, id)
      if (r.promoted) setError(`Termin je ponuđen sa liste čekanja: ${name(r.promoted)}.`)
      return update(() => r.db)
    }
    // Otkazan grupni trening: klijenti vide obaveštenje. Vraćen trening više nije „otkazan”.
    const cancelled = status === 'cancelled'
    update(d => ({ ...d, sessions: d.sessions.map(x => (x.id === id
      ? { ...x, status, late: cancelled ? x.late : undefined, cancelledBy: cancelled ? 'trainer' as const : undefined } : x)) }))
  }
  const del = async (s: Session) => {
    if (!(await ask(`Obrisati ${isGroup(s) ? s.title : name(s.clientId)}, ${fmtDay(s.date)} u ${s.time}? Ovo ne može da se vrati.`))) return
    update(d => ({ ...d, sessions: d.sessions.filter(x => x.id !== s.id) }))
  }

  const waiting = (s: Session) => db.waitlist.filter(w => w.date === s.date && w.time === s.time)
  const today = todayStr()
  const days = weekDays(offset)
  const pending = db.sessions.filter(s => s.status === 'requested').length
  const weekCount = db.sessions.filter(s => days.includes(s.date) && s.status === 'planned').length

  return (
    <>
      <h2>Termini</h2>
      <form onSubmit={add} className="card">
        <label className="check"><input type="checkbox" checked={group} onChange={e => setGroup(e.target.checked)} /> Grupni trening</label>
        {group ? (
          <div className="grid2">
            <input placeholder="Naziv (npr. Funkcionalni)" value={title} onChange={e => setTitle(e.target.value)} />
            <input type="number" min={2} value={capacity} onChange={e => setCapacity(Number(e.target.value))} title="Broj mesta" />
          </div>
        ) : (
          <select value={clientId} onChange={e => setClientId(e.target.value)}>
            <option value="">Izaberi klijenta</option>
            {db.clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
        {!group && info && info.status !== 'active' && <p className={`badge ${info.status}`}>⚠ Članarina: {info.label}</p>}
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

      {pending > 0 && <p className="badge expiring">{fmtCount(pending, 'zahtev čeka', 'zahteva čekaju', 'zahteva čeka')} potvrdu</p>}
      <div className="row weeknav">
        <button className="ghost" onClick={() => setOffset(offset - 1)}>←</button>
        <span>{offset === 0 ? 'Ova nedelja' : `${fmtDate(days[0])} – ${fmtDate(days[6])}`} <span className="muted">· {fmtCount(weekCount, 'trening', 'treninga', 'treninga')}</span></span>
        <button className="ghost" onClick={() => setOffset(offset + 1)}>→</button>
      </div>
      {days.map(day => {
        const list = db.sessions.filter(s => s.date === day).sort((a, b) => a.time.localeCompare(b.time))
        const free = day >= today ? freeSlots(db, day).length : 0
        return (
          <section key={day} className={day === today ? 'today' : ''}>
            <h3>{fmtDayLong(day)} <span className="muted small">{free > 0 ? fmtCount(free, 'slobodan termin', 'slobodna termina', 'slobodnih termina') : db.settings.blocked.includes(day) ? 'slobodan dan' : ''}</span></h3>
            {list.length === 0 && <p className="muted small">Nema treninga.</p>}
            {list.map(s => {
              const c = db.clients.find(x => x.id === s.clientId)
              const plan = db.plans.find(p => p.id === s.planId)
              return (
                <div key={s.id} className={`card row ${s.status}`}>
                  <span>
                    <strong>{s.time}</strong> · {isGroup(s) ? <><Icon n="users" size={16} /> {s.title} <span className="badge">{s.participants?.length ?? 0}/{s.capacity}</span></> : c?.name ?? '?'} <span className="muted">({s.duration} min)</span><br />
                    {isGroup(s) && <span className="muted small">{(s.participants ?? []).map(name).join(', ') || 'Još niko nije prijavljen'}{(s.waitlist?.length ?? 0) > 0 && ` · čeka ${s.waitlist!.length}`}<br /></span>}
                    {!isGroup(s) && waiting(s).length > 0 && <span className="muted small">Lista čekanja: {waiting(s).map(w => name(w.clientId)).join(', ')}<br /></span>}
                    <span className="muted">{plan && `${plan.name} · `}{s.note} {s.status === 'requested' && '— zahtev klijenta'}{s.status === 'cancelled' && (s.late ? '— kasno otkazan, računa se' : s.cancelledBy === 'client' ? '— otkazao klijent' : '— otkazan')}</span>
                  </span>
                  <span className="actions">
                    {s.status === 'requested' ? (
                      <>
                        <button onClick={() => setStatus(s.id, 'planned')}>Potvrdi</button>
                        <button className="ghost" onClick={() => setStatus(s.id, 'cancelled')}>Odbij</button>
                      </>
                    ) : s.status === 'planned' ? (
                      <>
                        <button aria-label="Odrađen" title="Odrađen" onClick={() => setStatus(s.id, 'done')}><Icon n="check" size={18} /></button>
                        <button className="ghost" onClick={() => setStatus(s.id, 'cancelled')}>Otkaži</button>
                      </>
                    ) : (
                      <button className="ghost" onClick={() => setStatus(s.id, 'planned')}>Vrati</button>
                    )}
                    <button className="danger" aria-label="Obriši" title="Obriši" onClick={() => del(s)}>✕</button>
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
