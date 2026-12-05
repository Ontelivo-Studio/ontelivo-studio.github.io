import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../store'
import { MembershipCard } from '../components'
import { useDialog } from '../dialog'

export default function ClientDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const { db, update } = useStore()
  const [weight, setWeight] = useState('')
  const { ask } = useDialog()
  const client = db.clients.find(c => c.id === id)
  if (!client) return <p>Klijent nije pronađen. <Link to="/">Nazad</Link></p>

  const patch = (p: Partial<typeof client>) =>
    update(d => ({ ...d, clients: d.clients.map(c => (c.id === client.id ? { ...c, ...p } : c)) }))

  const addWeight = (e: React.FormEvent) => {
    e.preventDefault()
    const w = parseFloat(weight.replace(',', '.'))
    if (!w) return
    patch({ measurements: [...client.measurements, { date: new Date().toISOString().slice(0, 10), weightKg: w }] })
    setWeight('')
  }

  const remove = async () => {
    if (!(await ask(`Obrisati ${client.name}? Brišu se i njegovi termini.`))) return
    update(d => ({
      ...d,
      clients: d.clients.filter(c => c.id !== client.id),
      sessions: d.sessions.filter(s => s.clientId !== client.id),
    }))
    nav('/')
  }

  const sessions = db.sessions.filter(s => s.clientId === client.id)
  const first = client.measurements[0]?.weightKg
  const last = client.measurements.at(-1)?.weightKg

  return (
    <>
      <Link to="/">← Klijenti</Link>
      <h2>{client.name}</h2>
      <div className="card">
        <label>Mejl (klijent se njime registruje)<input type="email" value={client.email ?? ''} onChange={e => patch({ email: e.target.value.trim().toLowerCase() })} /></label>
        <label>Cilj<input value={client.goal} onChange={e => patch({ goal: e.target.value })} /></label>
        <label>Beleške<textarea rows={3} value={client.notes} onChange={e => patch({ notes: e.target.value })} /></label>
      </div>
      <h3>Planovi klijenta</h3>
      <div className="card">
        {db.plans.length === 0 && <p className="muted">Prvo napravi plan u tabu Planovi.</p>}
        {db.plans.map(p => (
          <label key={p.id} className="check">
            <input type="checkbox" checked={client.planIds?.includes(p.id) ?? false}
              onChange={e => patch({ planIds: e.target.checked ? [...(client.planIds ?? []), p.id] : (client.planIds ?? []).filter(x => x !== p.id) })} />
            {p.name}
          </label>
        ))}
      </div>
      <h3>Članarina</h3>
      <MembershipCard client={client} />
      <h3>Napredak (kg)</h3>
      <form onSubmit={addWeight} className="card">
        <input inputMode="decimal" placeholder="Nova težina" value={weight} onChange={e => setWeight(e.target.value)} />
        <button>Dodaj merenje</button>
        {first !== undefined && last !== undefined && (
          <p className="muted">Početak {first} kg → sada {last} kg ({(last - first).toFixed(1)} kg)</p>
        )}
        <ul>{client.measurements.map((m, i) => <li key={i}>{m.date}: {m.weightKg} kg</li>)}</ul>
      </form>
      <h3>Termini</h3>
      {sessions.length === 0 && <p className="muted">Nema termina.</p>}
      <ul>{sessions.map(s => <li key={s.id}>{s.date} {s.time} {s.status === 'done' ? '✓' : s.status === 'cancelled' ? '✕ otkazan' : ''}</li>)}</ul>
      <button className="danger" onClick={remove}>Obriši klijenta</button>
    </>
  )
}
