import { useState, type ReactNode } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './auth'
import { useDialog } from './dialog'
import { demoData } from './seed'
import { useStore } from './store'
import { REMOTE } from './supabase'
import { Icon, initials, Sheet, type IconName } from './ui'
import Book from './client/Book'
import Home from './client/Home'
import Plan from './client/Plan'
import Clients from './pages/Clients'
import ClientDetail from './pages/ClientDetail'
import Login from './pages/Login'
import RemoteLogin from './pages/RemoteLogin'
import Schedule from './pages/Schedule'
import Plans from './pages/Plans'
import Settings from './pages/Settings'

const Shell = ({ children, right }: { children: ReactNode; right?: ReactNode }) => (
  <div className="app"><header><h1>FitPro</h1>{right}</header>{children}</div>
)

function Tab({ to, icon, label, count }: { to: string; icon: IconName; label: string; count?: number }) {
  return (
    <NavLink to={to} end={to === '/'}>
      <Icon n={icon} size={22} />
      <span>{label}</span>
      {!!count && <b className="nb" aria-label={`, ${count} na čekanju`}>{count}</b>}
    </NavLink>
  )
}

/** Svaki ulazak na zakazivanje počinje od početka (i kad se dodirne „Zakaži” sa samog zakazivanja). */
function BookPage({ clientId }: { clientId: string }) {
  const loc = useLocation()
  return <Book key={loc.key} clientId={clientId} />
}

function AccountSheet({ name, detail, onClose }: { name: string; detail: string; onClose: () => void }) {
  const { logout } = useAuth()
  const { update } = useStore()
  const { ask, toast } = useDialog()
  const nav = useNavigate()
  const reset = async () => {
    if (!(await ask('Vratiti demo podatke? Sve izmene napravljene u demu se brišu.'))) return
    update(() => demoData())
    onClose()
    nav('/')
    toast('Demo podaci su vraćeni')
  }
  return (
    <Sheet onClose={onClose} label="Nalog">
      <div className="acct">
        <span className="avatar lg">{initials(name)}</span>
        <span><b>{name}</b><br /><span className="muted">{detail}</span></span>
      </div>
      {!REMOTE && <button className="ghost wide" onClick={reset}>Vrati demo podatke</button>}
      <button className="ghost wide" onClick={() => { onClose(); nav('/'); logout() }}>
        {REMOTE ? 'Odjava' : 'Odjava (izbor drugog korisnika)'}
      </button>
      <button className="textbtn" onClick={onClose}>Zatvori</button>
    </Sheet>
  )
}

export default function App() {
  const { auth, ready, logout, refresh } = useAuth()
  const { db, loading, error, clearError } = useStore()
  const [acct, setAcct] = useState(false)

  if (!ready) return <Shell><main><p className="muted">Učitavanje…</p></main></Shell>
  if (!auth) return <Shell>{REMOTE ? <RemoteLogin /> : <Login />}</Shell>
  if (auth.role === 'client' && !auth.clientId) {
    return (
      <Shell right={<button className="ghost sm" onClick={logout}>Odjava</button>}>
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

  const trainer = auth.role === 'trainer'
  const me = trainer ? undefined : db.clients.find(c => c.id === auth.clientId)
  const who = trainer ? auth.name || 'Trener' : me?.name ?? auth.name ?? 'Klijent'
  const detail = auth.email || me?.email || (trainer ? 'Trener' : 'Klijent')
  const pending = db.sessions.filter(s => s.status === 'requested').length
  const cid = auth.clientId!

  return (
    <div className="app">
      <header>
        <h1>FitPro</h1>
        <button className="avatar" aria-label={`Nalog: ${who}`} onClick={() => setAcct(true)}>{initials(who)}</button>
      </header>
      <main>
        {error && <button className="error banner" onClick={clearError}>{error} ✕</button>}
        {loading ? <p className="muted">Učitavanje…</p> : trainer ? (
          <Routes>
            <Route path="/" element={<Clients />} />
            <Route path="/clients/:id" element={<ClientDetail />} />
            <Route path="/schedule" element={<Schedule />} />
            <Route path="/plans" element={<Plans />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        ) : (
          <Routes>
            <Route path="/" element={<Home clientId={cid} />} />
            <Route path="/book" element={<BookPage clientId={cid} />} />
            <Route path="/plan" element={<Plan clientId={cid} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        )}
      </main>
      <nav>
        {trainer ? (
          <>
            <Tab to="/" icon="users" label="Klijenti" />
            <Tab to="/schedule" icon="cal" label="Termini" count={pending} />
            <Tab to="/plans" icon="plan" label="Planovi" />
            <Tab to="/settings" icon="clock" label="Radno vreme" />
          </>
        ) : (
          <>
            <Tab to="/" icon="home" label="Početna" />
            <Tab to="/book" icon="cal" label="Zakaži" />
            <Tab to="/plan" icon="plan" label="Plan" />
          </>
        )}
      </nav>
      {acct && <AccountSheet name={who} detail={detail} onClose={() => setAcct(false)} />}
    </div>
  )
}
