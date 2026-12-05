import { cancelSession, findConflict, isGroup, isLate, joinGroup, leaveGroup, reschedule, todayStr, uid } from './lib'
import { useStore } from './store'
import { REMOTE, supabase } from './supabase'
import type { Session, SessionStatus } from './types'

/** Akcije klijenta: u demo režimu menjaju lokalne podatke, sa serverom idu kroz proverene funkcije. */
export function useClientActions(clientId: string) {
  const { db, update, reload } = useStore()

  async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await supabase!.rpc(fn, args)
    if (error) throw new Error(error.message)
    await reload()
    return data as T
  }
  const newStatus = (): SessionStatus => (db.settings.autoConfirm ? 'planned' : 'requested')

  return {
    async book(date: string, time: string): Promise<SessionStatus> {
      if (REMOTE) return rpc('client_book', { p_id: uid(), p_date: date, p_time: time })
      if (findConflict(db.sessions, { date, time, duration: db.settings.slot })) throw new Error('To vreme je upravo zauzeto. Izaberi drugo.')
      const status = newStatus()
      update(d => ({ ...d, sessions: [...d.sessions, { id: uid(), clientId, date, time, duration: d.settings.slot, note: '', status, by: 'client' }] }))
      return status
    },
    /** Novi trening se zakazuje, a stari otkazuje, u jednom koraku. */
    async reschedule(old: Session, date: string, time: string): Promise<SessionStatus> {
      if (REMOTE) return rpc('client_reschedule', { p_old: old.id, p_id: uid(), p_date: date, p_time: time })
      const status = newStatus()
      const s: Session = { id: uid(), clientId, date, time, duration: db.settings.slot, note: '', status, by: 'client', planId: old.planId }
      const next = reschedule(db, old.id, s, isLate(old, db.settings.lateHours))
      update(() => next)
      return status
    },
    async wait(date: string, time: string) {
      if (REMOTE) return rpc('client_wait', { p_id: uid(), p_date: date, p_time: time })
      update(d => ({ ...d, waitlist: [...d.waitlist, { id: uid(), clientId, date, time }] }))
    },
    async unwait(id: string) {
      if (REMOTE) return rpc('client_unwait', { p_id: id })
      update(d => ({ ...d, waitlist: d.waitlist.filter(x => x.id !== id) }))
    },
    async cancel(s: Session, late: boolean) {
      if (REMOTE) return rpc(isGroup(s) ? 'client_leave_group' : 'client_cancel', { p_id: s.id })
      update(d => (isGroup(s) ? leaveGroup(d, s.id, clientId, late) : cancelSession(d, s.id, late, 'client').db))
    },
    /** Vraća 'joined' ili 'waiting' (grupa je puna, klijent je na listi čekanja). */
    async joinGroup(id: string): Promise<'joined' | 'waiting'> {
      if (REMOTE) return rpc('client_join_group', { p_id: id })
      const s = db.sessions.find(x => x.id === id)
      const full = !!s && (s.participants?.length ?? 0) >= (s.capacity ?? 0)
      update(d => joinGroup(d, id, clientId))
      return full ? 'waiting' : 'joined'
    },
    async leaveGroupWaitlist(id: string) {
      if (REMOTE) return rpc('client_leave_group', { p_id: id })
      update(d => leaveGroup(d, id, clientId))
    },
    async addWeight(w: number) {
      if (REMOTE) return rpc('client_add_weight', { p_weight: w })
      update(d => ({ ...d, clients: d.clients.map(c => (c.id === clientId
        ? { ...c, measurements: [...c.measurements, { date: todayStr(), weightKg: w }] } : c)) }))
    },
  }
}
