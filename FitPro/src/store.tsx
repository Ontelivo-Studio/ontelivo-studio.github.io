import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { DB } from './types'
import { migrate } from './lib'

const KEY = 'fitpro-db-v1'
const empty: DB = { clients: [], sessions: [], plans: [] }

function load(): DB {
  try {
    return migrate(JSON.parse(localStorage.getItem(KEY) ?? '{}'))
  } catch {
    return empty
  }
}

export const uid = () => Math.random().toString(36).slice(2, 10)

interface Ctx { db: DB; update: (fn: (d: DB) => DB) => void }
const StoreCtx = createContext<Ctx>(null!)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<DB>(load)
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(db)), [db])
  return <StoreCtx value={{ db, update: fn => setDb(fn) }}>{children}</StoreCtx>
}

export const useStore = () => useContext(StoreCtx)
