import { NavLink, Route, Routes } from 'react-router-dom'
import Clients from './pages/Clients'
import ClientDetail from './pages/ClientDetail'
import Schedule from './pages/Schedule'
import Plans from './pages/Plans'

export default function App() {
  return (
    <div className="app">
      <header><h1>FitPro</h1></header>
      <main>
        <Routes>
          <Route path="/" element={<Clients />} />
          <Route path="/clients/:id" element={<ClientDetail />} />
          <Route path="/schedule" element={<Schedule />} />
          <Route path="/plans" element={<Plans />} />
        </Routes>
      </main>
      <nav>
        <NavLink to="/" end>Klijenti</NavLink>
        <NavLink to="/schedule">Termini</NavLink>
        <NavLink to="/plans">Planovi</NavLink>
      </nav>
    </div>
  )
}
