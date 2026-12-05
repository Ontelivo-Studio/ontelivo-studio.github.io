import type { ReactNode } from 'react'
import { NavLink, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth'
import { useStore } from './store'
import { REMOTE } from './supabase'
import Clients from './pages/Clients'
import ClientDetail from './pages/ClientDetail'
import ClientHome from './pages/ClientHome'
import Login from './pages/Login'
import RemoteLogin from './pages/RemoteLogin'
import Schedule from './pages/Schedule'
import Plans from './pages/Plans'
import Settings from './pages/Settings'

const Shell = ({ children, right }: { children: ReactNode; right?: ReactNode }) => (
  <div className="app"><header className="row"><h1>FitPro</h1>{right}</header>{children}</div>
)

export default function App() {
  const { auth, ready, logout, refresh } = useAuth()
  const { db, loading, error, clearError } = useStore()
  const out = <a href="#/" onClick={logout}>Odjava</a>

  if (!ready) return <Shell><main><p className="muted">Učitavanje…</p></main></Shell>
  if (!auth) return <Shell>{REMOTE ? <RemoteLogin /> : <Login />}</Shell>
  if (auth.role === 'client' && !auth.clientId) {
    return (
      <Shell right={<span className="muted">{out}</span>}>
        <main>
          <h2>Još malo…</h2>
          <div className="card">
            <p>Tvoj nalog ({auth.email}) još nije povezan sa trenerom.</p>
            <p className="muted">Zamoli trenera da te doda u FitPro sa ovim mejlom. Povezivanje je automatsko.</p>
            <button onClick={refresh}>Proveri ponovo</button>
          </div>
        </main>
      </Shell>
    )
  }
  if (!REMOTE && auth.role === 'client' && !db.clients.some(c => c.id === auth.clientId)) return <Shell><Login /></Shell>

  const who = auth.role === 'trainer' ? auth.name || 'Trener' : db.clients.find(c => c.id === auth.clientId)?.name ?? auth.name
  const pending = db.sessions.filter(s => s.status === 'requested').length

  return (
    <div className="app">
      <header className="row">
        <h1>FitPro</h1>
        <span className="muted">{who} · {out}</span>
      </header>
      <main>
        {error && <p className="error banner" onClick={clearError}>{error} ✕</p>}
        {loading ? <p className="muted">Učitavanje…</p> : auth.role === 'trainer' ? (
          <Routes>
            <Route path="/" element={<Clients />} />
            <Route path="/clients/:id" element={<ClientDetail />} />
            <Route path="/schedule" element={<Schedule />} />
            <Route path="/plans" element={<Plans />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        ) : (
          <Routes>
            <Route path="/" element={<ClientHome clientId={auth.clientId!} tab="home" />} />
            <Route path="/sessions" element={<ClientHome clientId={auth.clientId!} tab="sessions" />} />
          </Routes>
        )}
      </main>
      <nav>
        {auth.role === 'trainer' ? (
          <>
            <NavLink to="/" end>Klijenti</NavLink>
            <NavLink to="/schedule">Termini{pending > 0 && ` (${pending})`}</NavLink>
            <NavLink to="/plans">Planovi</NavLink>
            <NavLink to="/settings">Radno vreme</NavLink>
          </>
        ) : (
          <>
            <NavLink to="/" end>Pregled</NavLink>
            <NavLink to="/sessions">Termini</NavLink>
          </>
        )}
      </nav>
    </div>
  )
}
