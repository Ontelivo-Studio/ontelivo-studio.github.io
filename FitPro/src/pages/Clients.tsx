import { useState } from 'react'
import { Link } from 'react-router-dom'
import { uid, useStore } from '../store'
import { MembershipBadge } from '../components'
import { membershipInfo } from '../lib'
import { fmtCount } from '../format'
import { Icon } from '../ui'

export default function Clients() {
  const { db, update } = useStore()
  const [name, setName] = useState('')
  const [goal, setGoal] = useState('')
  const [email, setEmail] = useState('')

  const alerts = db.clients.filter(c => ['expiring', 'expired'].includes(membershipInfo(c, db.sessions).status)).length

  const add = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    update(d => ({ ...d, clients: [...d.clients, { id: uid(), name: name.trim(), goal, email: email.trim().toLowerCase(), notes: '', measurements: [] }] }))
    setName(''); setGoal(''); setEmail('')
  }

  return (
    <>
      <h2>Klijenti</h2>
      <form onSubmit={add} className="card">
        <input placeholder="Ime klijenta" value={name} onChange={e => setName(e.target.value)} />
        <input placeholder="Cilj (npr. mršavljenje)" value={goal} onChange={e => setGoal(e.target.value)} />
        <input type="email" placeholder="Mejl klijenta (za njegov nalog)" value={email} onChange={e => setEmail(e.target.value)} />
        <button>Dodaj klijenta</button>
      </form>
      {alerts > 0 && <p className="badge expiring"><Icon n="alert" size={14} /> {fmtCount(alerts, 'članarina ističe ili je istekla', 'članarine ističu ili su istekle', 'članarina ističe ili je isteklo')}</p>}
      {db.clients.length === 0 && <p className="muted">Još nema klijenata.</p>}
      {db.clients.map(c => (
        <Link key={c.id} to={`/clients/${c.id}`} className="card row">
          <span><strong>{c.name}</strong><br /><span className="muted">{c.goal}</span></span><MembershipBadge client={c} />
        </Link>
      ))}
    </>
  )
}
