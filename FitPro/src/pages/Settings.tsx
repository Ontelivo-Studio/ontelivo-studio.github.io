import { useState } from 'react'
import { useStore } from '../store'
import { todayStr } from '../lib'

const DAYS = [['Pon', 1], ['Uto', 2], ['Sre', 3], ['Čet', 4], ['Pet', 5], ['Sub', 6], ['Ned', 0]] as const

export default function Settings() {
  const { db, update } = useStore()
  const st = db.settings
  const [block, setBlock] = useState(todayStr())
  const set = (p: Partial<typeof st>) => update(d => ({ ...d, settings: { ...d.settings, ...p } }))

  return (
    <>
      <h2>Radno vreme</h2>
      <div className="card">
        <strong>Radni dani</strong>
        <div className="chips">
          {DAYS.map(([n, v]) => (
            <button key={v} className={st.workDays.includes(v) ? '' : 'ghost'}
              onClick={() => set({ workDays: st.workDays.includes(v) ? st.workDays.filter(x => x !== v) : [...st.workDays, v] })}>{n}</button>
          ))}
        </div>
        <div className="grid2">
          <label>Od<input type="time" value={st.start} onChange={e => set({ start: e.target.value })} /></label>
          <label>Do<input type="time" value={st.end} onChange={e => set({ end: e.target.value })} /></label>
        </div>
        <label>Dužina termina
          <select value={st.slot} onChange={e => set({ slot: Number(e.target.value) })}>
            {[30, 45, 60, 90].map(m => <option key={m} value={m}>{m} min</option>)}
          </select>
        </label>
      </div>
      <h2>Pravila</h2>
      <div className="card">
        <label className="check"><input type="checkbox" checked={st.autoConfirm} onChange={e => set({ autoConfirm: e.target.checked })} />
          Termini koje klijent izabere među slobodnima potvrđuju se automatski</label>
        <label>Kasno otkazivanje: manje od (sati) pre termina
          <input type="number" min={0} value={st.lateHours} onChange={e => set({ lateHours: Number(e.target.value) })} />
        </label>
        <p className="muted">Termin otkazan kasnije od ovog roka troši se iz paketa.</p>
      </div>
      <h2>Slobodni dani</h2>
      <div className="card">
        <div className="inline"><input type="date" value={block} onChange={e => setBlock(e.target.value)} />
          <button onClick={() => !st.blocked.includes(block) && set({ blocked: [...st.blocked, block].sort() })}>Dodaj</button></div>
        {st.blocked.length === 0 && <p className="muted">Nema blokiranih dana.</p>}
        {st.blocked.map(d => (
          <div key={d} className="row">{d}<button className="ghost" onClick={() => set({ blocked: st.blocked.filter(x => x !== d) })}>✕</button></div>
        ))}
      </div>
    </>
  )
}
