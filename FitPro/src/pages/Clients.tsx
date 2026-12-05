import { useState } from 'react'
import { Link } from 'react-router-dom'
import { uid, useStore } from '../store'

export default function Clients() {
  const { db, update } = useStore()
  const [name, setName] = useState('')
  const [goal, setGoal] = useState('')

  const add = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    update(d => ({ ...d, clients: [...d.clients, { id: uid(), name: name.trim(), goal, notes: '', measurements: [] }] }))
    setName(''); setGoal('')
  }

  return (
    <>
      <h2>Klijenti</h2>
      <form onSubmit={add} className="card">
        <input placeholder="Ime klijenta" value={name} onChange={e => setName(e.target.value)} />
        <input placeholder="Cilj (npr. mršavljenje)" value={goal} onChange={e => setGoal(e.target.value)} />
        <button>Dodaj klijenta</button>
      </form>
      {db.clients.length === 0 && <p className="muted">Još nema klijenata.</p>}
      {db.clients.map(c => (
        <Link key={c.id} to={`/clients/${c.id}`} className="card row">
          <strong>{c.name}</strong><span className="muted">{c.goal}</span>
        </Link>
      ))}
    </>
  )
}
