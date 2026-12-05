import { NavLink, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth'
import { useStore } from './store'
import Clients from './pages/Clients'
import ClientDetail from './pages/ClientDetail'
import ClientHome from './pages/ClientHome'
import Login from './pages/Login'
import Schedule from './pages/Schedule'
import Plans from './pages/Plans'
import Settings from './pages/Settings'

export default function App() {
  const { auth, logout } = useAuth()
  const { db } = useStore()
  if (!auth || (auth.role === 'client' && !db.clients.some(c => c.id === auth.clientId))) {
    return <div className="app"><header><h1>FitPro</h1></header><Login /></div>
  }
  const who = auth.role === 'trainer' ? 'Trener' : db.clients.find(c => c.id === auth.clientId)?.name
  const pending = db.sessions.filter(s => s.status === 'requested').length

  return (
    <div className="app">
      <header className="row">
        <h1>FitPro</h1>
        <span className="muted">{who} · <a href="#/" onClick={logout}>Odjava</a></span>
      </header>
      <main>
        {auth.role === 'trainer' ? (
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
