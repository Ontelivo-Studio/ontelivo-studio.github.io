import type { Client, DB, Membership, Session } from './types'

export const todayStr = () => localISO(new Date())
export function localISO(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
export function addDays(date: string, n: number) {
  const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() + n); return localISO(d)
}
export function addMonths(date: string, n: number) {
  const d = new Date(date + 'T12:00:00'); d.setMonth(d.getMonth() + n); return localISO(d)
}
export const daysBetween = (a: string, b: string) =>
  Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / 86400000)
export const fmtDate = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('sr-Latn-RS', { weekday: 'short', day: 'numeric', month: 'numeric' })
export const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }

/** Termini istog treninga ne smeju da se preklapaju. */
export function findConflict(sessions: Session[], c: { date: string; time: string; duration: number }) {
  const s = toMin(c.time), e = s + c.duration
  return sessions.find(x => (x.status === 'planned' || x.status === 'done') && x.date === c.date && toMin(x.time) < e && s < toMin(x.time) + x.duration)
}

export type MStatus = 'none' | 'active' | 'expiring' | 'expired'
export interface MInfo { status: MStatus; label: string; used: number; remaining: number; paid: number; debt: number }

export function membershipInfo(client: Client, sessions: Session[], today = todayStr()): MInfo {
  const m = client.membership
  if (!m) return { status: 'none', label: 'Bez članarine', used: 0, remaining: 0, paid: 0, debt: 0 }
  const paid = m.payments.reduce((a, p) => a + p.amount, 0)
  const debt = Math.max(0, m.price - paid)
  const used = sessions.filter(s => s.clientId === client.id && s.status === 'done' && s.date >= m.startDate).length
  if (m.type === 'monthly') {
    const left = daysBetween(today, m.endDate)
    if (left < 0) return { status: 'expired', label: `Istekla pre ${-left} d`, used, remaining: 0, paid, debt }
    if (left <= 7) return { status: 'expiring', label: `Ističe za ${left} d`, used, remaining: 0, paid, debt }
    return { status: 'active', label: `Važi do ${m.endDate}`, used, remaining: 0, paid, debt }
  }
  const remaining = m.totalSessions - used
  if (remaining <= 0) return { status: 'expired', label: 'Paket potrošen', used, remaining: 0, paid, debt }
  if (remaining <= 2) return { status: 'expiring', label: `Ostalo ${remaining} termina`, used, remaining, paid, debt }
  return { status: 'active', label: `Ostalo ${remaining}/${m.totalSessions}`, used, remaining, paid, debt }
}

export function newMembership(type: Membership['type'], price: number, total: number): Membership {
  const start = todayStr()
  return { type, startDate: start, endDate: addMonths(start, 1), totalSessions: total, price, payments: [] }
}

/** Stari podaci (done: boolean) -> status. */
export function migrate(raw: Partial<DB>): DB {
  return {
    clients: raw.clients ?? [],
    plans: raw.plans ?? [],
    sessions: (raw.sessions ?? []).map((s: any) => ({
      duration: 60, ...s, status: s.status ?? (s.done ? 'done' : 'planned'),
    })),
  }
}
