import { useState } from 'react'
import { uid, useStore } from '../store'

const today = () => new Date().toISOString().slice(0, 10)

export default function Schedule() {
  const { db, update } = useStore()
  const [clientId, setClientId] = useState('')
  const [date, setDate] = useState(today())
  const [time, setTime] = useState('10:00')
  const [note, setNote] = useState('')

  const add = (e: React.FormEvent) => {
    e.preventDefault()
    if (!clientId) return
    update(d => ({ ...d, sessions: [...d.sessions, { id: uid(), clientId, date, time, note, done: false }] }))
    setNote('')
  }
  const toggle = (id: string) =>
    update(d => ({ ...d, sessions: d.sessions.map(s => (s.id === id ? { ...s, done: !s.done } : s)) }))
  const del = (id: string) => update(d => ({ ...d, sessions: d.sessions.filter(s => s.id !== id) }))

  const sorted = [...db.sessions].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))

  return (
    <>
      <h2>Termini</h2>
      <form onSubmit={add} className="card">
        <select value={clientId} onChange={e => setClientId(e.target.value)}>
          <option value="">Izaberi klijenta</option>
          {db.clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input type="date" value={date} onChange={e => setDate(e.target.value)} />
        <input type="time" value={time} onChange={e => setTime(e.target.value)} />
        <input placeholder="Beleška" value={note} onChange={e => setNote(e.target.value)} />
        <button>Zakaži termin</button>
      </form>
      {sorted.length === 0 && <p className="muted">Nema zakazanih termina.</p>}
      {sorted.map(s => (
        <div key={s.id} className={`card row ${s.done ? 'done' : ''}`}>
          <span>
            <strong>{db.clients.find(c => c.id === s.clientId)?.name ?? '?'}</strong><br />
            <span className="muted">{s.date} {s.time} {s.note}</span>
          </span>
          <span>
            <button onClick={() => toggle(s.id)}>{s.done ? 'Vrati' : 'Završen'}</button>{' '}
            <button className="danger" onClick={() => del(s.id)}>✕</button>
          </span>
        </div>
      ))}
    </>
  )
}
