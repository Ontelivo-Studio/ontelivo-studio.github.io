import { migrate } from './lib'
import { supabase } from './supabase'
import type { DB, Session } from './types'

const sb = () => supabase!
const TABLES = ['clients', 'plans', 'sessions', 'waitlist'] as const

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : (e as { message?: string })?.message ?? String(e))

async function rows(table: string) {
  const { data, error } = await sb().from(table).select('data')
  if (error) throw error
  return data.map(r => r.data)
}

/** Sve što ulogovani korisnik sme da vidi (RLS na serveru filtrira). */
export async function loadDB(role: 'trainer' | 'client'): Promise<DB> {
  const [clients, plans, sessions, waitlist, settings] = await Promise.all(
    ['clients', 'plans', 'sessions', 'waitlist', 'settings'].map(rows))
  let all: Session[] = sessions
  if (role === 'client') {
    // Tuđi termini dolaze samo kao zauzeto vreme, bez imena.
    const { data, error } = await sb().rpc('busy_slots')
    if (error) throw error
    all = [...all, ...(data as { id: string; date: string; time: string; duration: number }[]).map(b => ({
      id: 'busy-' + b.id, clientId: '', date: b.date, time: b.time, duration: b.duration, note: '', status: 'planned' as const,
    }))]
  }
  return migrate({ clients, plans, sessions: all, waitlist, settings: settings[0] })
}

/** Šalje serveru samo redove koji su se promenili između dva stanja. */
export async function syncDiff(prev: DB, next: DB, trainerId: string) {
  for (const t of TABLES) {
    const before = new Map((prev[t] as { id: string }[]).map(r => [r.id, JSON.stringify(r)]))
    const after = next[t] as { id: string }[]
    const changed = after.filter(r => before.get(r.id) !== JSON.stringify(r))
      .map(r => ({ id: r.id, trainer_id: trainerId, data: r }))
    const keep = new Set(after.map(r => r.id))
    const removed = [...before.keys()].filter(id => !keep.has(id))
    if (changed.length) { const { error } = await sb().from(t).upsert(changed); if (error) throw error }
    if (removed.length) { const { error } = await sb().from(t).delete().in('id', removed); if (error) throw error }
  }
  if (JSON.stringify(prev.settings) !== JSON.stringify(next.settings)) {
    const { error } = await sb().from('settings').upsert({ trainer_id: trainerId, data: next.settings })
    if (error) throw error
  }
}
