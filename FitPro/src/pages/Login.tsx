import { useState } from 'react'
import { useAuth } from '../auth'
import { demoData } from '../seed'
import { useStore } from '../store'

export default function Login() {
  const { login } = useAuth()
  const { db, update } = useStore()
  const [clientId, setClientId] = useState('')

  return (
    <main>
      <h2>Dobrodošli u FitPro</h2>
      <p className="muted">Demo režim: izaberi ko si. Prava prijava (mejl + lozinka) dolazi sa serverom.</p>
      {db.clients.length === 0 && (
        <div className="card">
          <p>Još nema podataka.</p>
          <button onClick={() => update(() => demoData())}>Učitaj demo podatke</button>
        </div>
      )}
      <div className="card">
        <strong>Trener</strong>
        <button onClick={() => login({ role: 'trainer' })}>Uđi kao trener</button>
      </div>
      <div className="card">
        <strong>Klijent</strong>
        <select value={clientId} onChange={e => setClientId(e.target.value)}>
          <option value="">Izaberi klijenta</option>
          {db.clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button disabled={!clientId} onClick={() => login({ role: 'client', clientId })}>Uđi kao klijent</button>
      </div>
    </main>
  )
}
