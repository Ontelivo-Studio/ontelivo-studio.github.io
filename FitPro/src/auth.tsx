import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export interface Auth { role: 'trainer' | 'client'; clientId?: string }
const KEY = 'fitpro-auth-v1'
interface Ctx { auth: Auth | null; login: (a: Auth) => void; logout: () => void }
const C = createContext<Ctx>(null!)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<Auth | null>(() => JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(auth)), [auth])
  return <C value={{ auth, login: setAuth, logout: () => setAuth(null) }}>{children}</C>
}
export const useAuth = () => useContext(C)
