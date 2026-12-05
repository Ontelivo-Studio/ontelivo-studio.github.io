import { useState } from 'react'
import { uid, useStore } from '../store'
import { useDialog } from '../dialog'
import type { Plan } from '../types'

export default function Plans() {
  const { db, update } = useStore()
  const [name, setName] = useState('')
  const { ask } = useDialog()

  const add = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    update(d => ({ ...d, plans: [...d.plans, { id: uid(), name: name.trim(), exercises: [] }] }))
    setName('')
  }
  const addEx = (planId: string, f: FormData) => {
    const ex = String(f.get('name') ?? '').trim()
    if (!ex) return
    const sets = Number(f.get('sets')) || 3
    const reps = String(f.get('reps') ?? '10')
    update(d => ({
      ...d,
      plans: d.plans.map(p => (p.id === planId ? { ...p, exercises: [...p.exercises, { name: ex, sets, reps }] } : p)),
    }))
  }
  const del = async (plan: Plan) => {
    if (!(await ask(`Obrisati plan „${plan.name}”?`))) return
    update(d => ({ ...d, plans: d.plans.filter(p => p.id !== plan.id) }))
  }

  return (
    <>
      <h2>Planovi treninga</h2>
      <form onSubmit={add} className="card">
        <input placeholder="Naziv plana (npr. Gornji deo A)" value={name} onChange={e => setName(e.target.value)} />
        <button>Novi plan</button>
      </form>
      {db.plans.map(p => (
        <div key={p.id} className="card">
          <div className="row"><strong>{p.name}</strong><button className="danger" aria-label="Obriši plan" onClick={() => del(p)}>✕</button></div>
          <ul>{p.exercises.map((e, i) => <li key={i}>{e.name}: {e.sets} × {e.reps}</li>)}</ul>
          <form
            className="inline"
            onSubmit={e => {
              e.preventDefault()
              addEx(p.id, new FormData(e.currentTarget))
              e.currentTarget.reset()
            }}
          >
            <input name="name" placeholder="Vežba" />
            <input name="sets" placeholder="Serije" inputMode="numeric" size={4} />
            <input name="reps" placeholder="Ponavlj." size={5} />
            <button>+</button>
          </form>
        </div>
      ))}
    </>
  )
}
