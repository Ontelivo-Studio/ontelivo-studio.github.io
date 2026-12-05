import { createContext, useContext, useRef, useState, type ReactNode } from 'react'

interface Req { msg: string; input?: string; resolve: (v: string | null) => void }
interface Ctx {
  ask: (msg: string) => Promise<boolean>
  askValue: (msg: string, initial: string) => Promise<string | null>
  toast: (msg: string) => void
}
const C = createContext<Ctx>(null!)

/** Prozori za potvrdu unutar aplikacije (sistemski confirm/prompt su blokirani u nekim okruženjima). */
export function DialogProvider({ children }: { children: ReactNode }) {
  const [req, setReq] = useState<Req | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const timer = useRef<number>(undefined)
  const toast = (msg: string) => { setNote(msg); clearTimeout(timer.current); timer.current = window.setTimeout(() => setNote(null), 3200) }
  const open = (msg: string, input?: string) => new Promise<string | null>(resolve => setReq({ msg, input, resolve }))
  const close = (v: string | null) => { req?.resolve(v); setReq(null) }
  return (
    <C value={{ ask: async m => (await open(m)) !== null, askValue: (m, i) => open(m, i), toast }}>
      {children}
      {note && <div className="toast" role="status">{note}</div>}
      {req && (
        <div className="overlay" onClick={() => close(null)}>
          <form className="dialog card" onClick={e => e.stopPropagation()} onSubmit={e => { e.preventDefault(); close(req.input ?? '') }}>
            <p>{req.msg}</p>
            {req.input !== undefined && (
              <input autoFocus inputMode="decimal" value={req.input} onChange={e => setReq({ ...req, input: e.target.value })} />
            )}
            <div className="row">
              <button type="button" className="ghost" onClick={() => close(null)}>Odustani</button>
              <button autoFocus={req.input === undefined}>U redu</button>
            </div>
          </form>
        </div>
      )}
    </C>
  )
}
export const useDialog = () => useContext(C)
