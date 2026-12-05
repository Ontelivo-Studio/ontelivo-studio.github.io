import { useState } from 'react'
import { useStore } from '../store'
import { todayStr } from '../lib'
import { fmtDay } from '../format'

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
        <label>Dužina treninga
          <select value={st.slot} onChange={e => set({ slot: Number(e.target.value) })}>
            {[30, 45, 60, 90].map(m => <option key={m} value={m}>{m} min</option>)}
          </select>
        </label>
      </div>
      <h2>Pravila</h2>
      <div className="card">
        <label className="check"><input type="checkbox" checked={st.autoConfirm} onChange={e => set({ autoConfirm: e.target.checked })} />
          Treninge koje klijent izabere među slobodnim vremenima potvrđuj automatski</label>
        <label>Kasno otkazivanje: manje od ovoliko sati pre treninga
          <input type="number" min={0} value={st.lateHours} onChange={e => set({ lateHours: Number(e.target.value) })} />
        </label>
        <p className="muted">Kod paketa se trening otkazan posle ovog roka računa kao iskorišćen. Klijent to vidi pre nego što otkaže.</p>
      </div>
      <h2>Slobodni dani</h2>
      <div className="card">
        <div className="inline"><input type="date" value={block} onChange={e => setBlock(e.target.value)} />
          <button onClick={() => !st.blocked.includes(block) && set({ blocked: [...st.blocked, block].sort() })}>Dodaj</button></div>
        {st.blocked.length === 0 && <p className="muted">Nema blokiranih dana.</p>}
        {st.blocked.map(d => (
          <div key={d} className="row">{fmtDay(d)}<button className="ghost" aria-label="Ukloni" onClick={() => set({ blocked: st.blocked.filter(x => x !== d) })}>✕</button></div>
        ))}
      </div>
    </>
  )
}
