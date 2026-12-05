import { cancelSession, isGroup, joinGroup, leaveGroup, todayStr, uid } from './lib'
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

  return {
    async book(date: string, time: string): Promise<SessionStatus> {
      if (REMOTE) return rpc('client_book', { p_id: uid(), p_date: date, p_time: time })
      const st = db.settings
      const status: SessionStatus = st.autoConfirm ? 'planned' : 'requested'
      update(d => ({ ...d, sessions: [...d.sessions, { id: uid(), clientId, date, time, duration: st.slot, note: '', status, by: 'client' }] }))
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
      update(d => (isGroup(s) ? leaveGroup(d, s.id, clientId, late) : cancelSession(d, s.id, late).db))
    },
    async joinGroup(id: string) {
      if (REMOTE) return rpc('client_join_group', { p_id: id })
      update(d => joinGroup(d, id, clientId))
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
