import { useState } from 'react'
import { useClientActions } from '../actions'
import { useDialog } from '../dialog'
import { fmtDate, fmtDayLong, fmtKg } from '../format'
import { upcomingFor } from '../lib'
import { errMsg } from '../remote'
import { useStore } from '../store'
import type { Plan as PlanT } from '../types'

export default function Plan({ clientId }: { clientId: string }) {
  const { db } = useStore()
  const act = useClientActions(clientId)
  const { toast } = useDialog()
  const [weight, setWeight] = useState('')
  const [busy, setBusy] = useState(false)
  const client = db.clients.find(c => c.id === clientId)
  if (!client) return null

  // Prvo plan za trening koji sledi, pa ostali planovi koje je trener dodelio.
  const upcoming = upcomingFor(db, clientId)
  const next = upcoming.find(s => db.plans.some(p => p.id === s.planId))
  const nextPlan = next && db.plans.find(p => p.id === next.planId)
  const others = db.plans.filter(p => client.planIds?.includes(p.id) && p.id !== nextPlan?.id)
  const ms = client.measurements
  const first = ms[0]
  const last = ms.at(-1)
  const diff = first && last && ms.length > 1 ? Math.round((last.weightKg - first.weightKg) * 10) / 10 : null

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const w = parseFloat(weight.replace(',', '.'))
    if (!(w >= 20 && w <= 400)) return toast('Upiši težinu u kilogramima, na primer 79,5')
    setBusy(true)
    try {
      await act.addWeight(w)
      setWeight('')
      toast(`Sačuvano: ${fmtKg(w)}`)
    } catch (err) {
      toast('Nije uspelo: ' + errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <h2>Plan</h2>
      {client.goal && <p className="muted">Cilj: {client.goal}</p>}

      {nextPlan && next && (
        <div className="hero">
          <span className="lbl">{next === upcoming[0] ? 'Za sledeći trening' : 'Za trening'}</span>
          <p className="when">{fmtDayLong(next.date)} u {next.time}</p>
          <PlanBody p={nextPlan} />
        </div>
      )}
      {others.length > 0 && <p className="sec">{nextPlan ? 'Ostali planovi' : 'Moji planovi'}</p>}
      {others.map(p => <div key={p.id} className="card"><PlanBody p={p} /></div>)}
      {!nextPlan && others.length === 0 && <p className="muted">Trener ti još nije dodelio plan.</p>}

      <p className="sec">Težina</p>
      <div className="mcard">
        {last ? (
          <>
            <p className="wbig">{fmtKg(last.weightKg)}</p>
            <p className="muted">{diff !== null
              ? `${diff > 0 ? '+' : diff < 0 ? '−' : ''}${fmtKg(Math.abs(diff))} od ${fmtDate(first!.date)}`
              : `Izmereno ${fmtDate(last.date)}`}</p>
          </>
        ) : <p className="muted">Još nema merenja. Upiši prvo.</p>}
        <form onSubmit={save} className="wform">
          <input inputMode="decimal" placeholder="Današnja težina (kg)" aria-label="Današnja težina u kilogramima"
            value={weight} onChange={e => setWeight(e.target.value)} />
          <button disabled={busy || !weight.trim()}>Sačuvaj</button>
        </form>
        {ms.length > 1 && (
          <ul className="ex">
            {ms.slice(-5).reverse().map((m, i) => <li key={i}><span>{fmtDate(m.date)}</span><b>{fmtKg(m.weightKg)}</b></li>)}
          </ul>
        )}
      </div>
    </>
  )
}

function PlanBody({ p }: { p: PlanT }) {
  return (
    <>
      <p className="pname">{p.name}</p>
      {p.exercises.length === 0
        ? <p className="muted">Vežbe još nisu upisane.</p>
        : <ul className="ex">{p.exercises.map((e, i) => <li key={i}><span>{e.name}</span><b>{e.sets} × {e.reps}</b></li>)}</ul>}
    </>
  )
}
