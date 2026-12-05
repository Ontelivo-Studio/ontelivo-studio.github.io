import { useAuth } from '../auth'
import { demoData } from '../seed'
import { useStore } from '../store'
import { Icon, initials } from '../ui'

export default function Login() {
  const { login } = useAuth()
  const { db, update } = useStore()

  return (
    <main>
      <h2>Dobro došli u FitPro</h2>
      <p className="muted">Ovo je demo: izaberi ko si. Podaci ostaju samo u ovom pregledaču.</p>
      {db.clients.length === 0 && (
        <div className="card">
          <p>Još nema podataka.</p>
          <button onClick={() => update(() => demoData())}>Učitaj demo podatke</button>
        </div>
      )}
      {db.clients.length > 0 && <p className="sec">Klijent</p>}
      {db.clients.map(c => (
        <button key={c.id} className="line" onClick={() => login({ role: 'client', clientId: c.id })}>
          <span className="avatar">{initials(c.name)}</span>
          <span className="grow"><b>{c.name}</b>{c.goal && <><br /><span className="muted">{c.goal}</span></>}</span>
          <Icon n="chev" size={18} />
        </button>
      ))}
      <p className="sec">Trener</p>
      <button className="line" onClick={() => login({ role: 'trainer' })}>
        <span className="avatar"><Icon n="users" size={18} /></span>
        <span className="grow"><b>Uđi kao trener</b></span>
        <Icon n="chev" size={18} />
      </button>
    </main>
  )
}
