import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { DB } from './types'
import { migrate } from './lib'
import { useAuth } from './auth'
import { errMsg, loadDB, syncDiff } from './remote'
import { REMOTE, supabase } from './supabase'

export { uid } from './lib'

interface Ctx {
  db: DB
  update: (fn: (d: DB) => DB) => void
  reload: () => Promise<void>
  loading: boolean
  error: string
  clearError: () => void
}
const StoreCtx = createContext<Ctx>(null!)
const KEY = 'fitpro-db-v1'

function LocalStore({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<DB>(() => {
    try { return migrate(JSON.parse(localStorage.getItem(KEY) ?? '{}')) } catch { return migrate({}) }
  })
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(db)) } catch { /* bez trajnog čuvanja */ }
  }, [db])
  return (
    <StoreCtx value={{ db, update: fn => setDb(fn), reload: async () => {}, loading: false, error: '', clearError: () => {} }}>
      {children}
    </StoreCtx>
  )
}

/**
 * Trener menja podatke lokalno (odmah se vidi), a promene se šalju serveru u paketu posle 400 ms.
 * Klijent ne menja podatke direktno nego kroz serverske funkcije (actions.ts).
 */
function RemoteStore({ children }: { children: ReactNode }) {
  const { auth } = useAuth()
  const [db, setDb] = useState<DB>(() => migrate({}))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const cur = useRef(db)
  const synced = useRef(db)
  const flushing = useRef(false)
  const wantReload = useRef(false)
  const timer = useRef<number>(undefined)
  const key = auth && (auth.role === 'trainer' || auth.clientId) ? `${auth.userId}:${auth.role}:${auth.clientId ?? ''}` : ''
  const role = auth?.role
  const userId = auth?.userId

  const reload = useCallback(async () => {
    if (!key || !role) return
    if (flushing.current || cur.current !== synced.current) { wantReload.current = true; return }
    try {
      const d = await loadDB(role)
      if (flushing.current || cur.current !== synced.current) { wantReload.current = true; return }
      cur.current = d; synced.current = d; setDb(d); setError('')
    } catch (e) {
      setError('Greška pri učitavanju: ' + errMsg(e))
    }
  }, [key, role])

  const flush = useCallback(async () => {
    if (flushing.current || !userId) return
    flushing.current = true
    try {
      while (cur.current !== synced.current) {
        const target = cur.current
        await syncDiff(synced.current, target, userId)
        synced.current = target
      }
    } catch (e) {
      setError('Promena nije sačuvana: ' + errMsg(e))
      synced.current = cur.current
      wantReload.current = true
    } finally {
      flushing.current = false
    }
    if (wantReload.current) { wantReload.current = false; reload() }
  }, [userId, reload])

  const update = useCallback((fn: (d: DB) => DB) => {
    const next = fn(cur.current)
    cur.current = next
    setDb(next)
    if (role === 'trainer') { clearTimeout(timer.current); timer.current = window.setTimeout(flush, 400) }
  }, [role, flush])

  useEffect(() => {
    const empty = migrate({})
    cur.current = empty; synced.current = empty; setDb(empty)
    if (!key) return
    setLoading(true)
    reload().finally(() => setLoading(false))
  }, [key, reload])

  useEffect(() => {
    if (!key) return
    const sb = supabase!
    let t: number | undefined
    const later = () => { clearTimeout(t); t = window.setTimeout(reload, 500) }
    const ch = sb.channel('fitpro-' + key)
    for (const table of ['clients', 'plans', 'sessions', 'waitlist', 'settings']) {
      ch.on('postgres_changes', { event: '*', schema: 'public', table }, later)
    }
    ch.subscribe()
    const onVis = () => (document.hidden ? flush() : reload())
    document.addEventListener('visibilitychange', onVis)
    const iv = window.setInterval(reload, 60_000)
    return () => {
      sb.removeChannel(ch); clearTimeout(t); clearInterval(iv)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [key, reload, flush])

  return <StoreCtx value={{ db, update, reload, loading, error, clearError: () => setError('') }}>{children}</StoreCtx>
}

export function StoreProvider({ children }: { children: ReactNode }) {
  return REMOTE ? <RemoteStore>{children}</RemoteStore> : <LocalStore>{children}</LocalStore>
}

export const useStore = () => useContext(StoreCtx)
