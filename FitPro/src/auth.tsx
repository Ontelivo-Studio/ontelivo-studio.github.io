import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session as AuthSession } from '@supabase/supabase-js'
import { REMOTE, supabase } from './supabase'

export interface Auth { role: 'trainer' | 'client'; clientId?: string; userId?: string; name?: string; email?: string }
interface Ctx {
  auth: Auth | null
  ready: boolean
  login: (a: Auth) => void // samo demo režim
  logout: () => void
  refresh: () => void
}
const C = createContext<Ctx>(null!)
const KEY = 'fitpro-auth-v1'

function LocalAuth({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<Auth | null>(() => {
    try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null }
  })
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(auth)) } catch { /* bez trajnog čuvanja */ }
  }, [auth])
  return <C value={{ auth, ready: true, login: setAuth, logout: () => setAuth(null), refresh: () => {} }}>{children}</C>
}

function RemoteAuth({ children }: { children: ReactNode }) {
  const sb = supabase!
  const [session, setSession] = useState<AuthSession | null>(null)
  const [auth, setAuth] = useState<Auth | null>(null)
  const [ready, setReady] = useState(false)

  const resolve = useCallback(async (s: AuthSession | null) => {
    if (!s) { setAuth(null); setReady(true); return }
    const userId = s.user.id
    const { data: prof } = await sb.from('profiles').select('role, name').eq('id', userId).maybeSingle()
    const role: Auth['role'] = prof?.role === 'trainer' ? 'trainer' : 'client'
    let clientId: string | undefined
    if (role === 'client') {
      const { data } = await sb.from('clients').select('id').eq('user_id', userId).limit(1)
      clientId = data?.[0]?.id
    }
    setAuth({ role, clientId, userId, name: prof?.name ?? '', email: s.user.email })
    setReady(true)
  }, [sb])

  useEffect(() => {
    const { data } = sb.auth.onAuthStateChange((_event, s) => {
      setSession(s)
      setTimeout(() => resolve(s)) // ne čekati Supabase pozive unutar ovog callback-a
    })
    return () => data.subscription.unsubscribe()
  }, [sb, resolve])

  return (
    <C value={{ auth, ready, login: () => {}, logout: () => { sb.auth.signOut() }, refresh: () => resolve(session) }}>
      {children}
    </C>
  )
}

export function AuthProvider({ children }: { children: ReactNode }) {
  return REMOTE ? <RemoteAuth>{children}</RemoteAuth> : <LocalAuth>{children}</LocalAuth>
}
export const useAuth = () => useContext(C)
