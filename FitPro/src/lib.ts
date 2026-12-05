import type { Client, DB, Membership, Session, Settings } from './types'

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
  const used = sessions.filter(s => s.clientId === client.id && (s.status === 'done' || (s.status === 'cancelled' && s.late)) && s.date >= m.startDate).length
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
    settings: { ...DEFAULT_SETTINGS, ...raw.settings },
    sessions: (raw.sessions ?? []).map((s: any) => ({
      duration: 60, ...s, status: s.status ?? (s.done ? 'done' : 'planned'),
    })),
  }
}

export const DEFAULT_SETTINGS: Settings = {
  workDays: [1, 2, 3, 4, 5], start: '08:00', end: '20:00', slot: 60, autoConfirm: false, lateHours: 24, blocked: [],
}

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/** Slobodni termini trenera za dati dan (radno vreme, praznici, zauzeti, prošlost). */
export function freeSlots(db: DB, date: string, now = new Date()): string[] {
  const st = db.settings
  const dow = new Date(date + 'T12:00:00').getDay()
  if (!st.workDays.includes(dow) || st.blocked.includes(date)) return []
  const out: string[] = []
  for (let t = toMin(st.start); t + st.slot <= toMin(st.end); t += st.slot) {
    const time = hhmm(t)
    if (new Date(`${date}T${time}`) <= now) continue
    if (findConflict(db.sessions, { date, time, duration: st.slot })) continue
    out.push(time)
  }
  return out
}

export const hoursUntil = (s: { date: string; time: string }, now = new Date()) =>
  (new Date(`${s.date}T${s.time}`).getTime() - now.getTime()) / 3600000

export function weekDays(offset: number, today = todayStr()) {
  const d = new Date(today + 'T12:00:00')
  const monday = addDays(today, -((d.getDay() + 6) % 7) + offset * 7)
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

export function icsFor(s: Session, title: string) {
  const f = (date: string, time: string) => date.replace(/-/g, '') + 'T' + time.replace(':', '') + '00'
  const end = hhmm(toMin(s.time) + s.duration)
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FitPro//SR', 'BEGIN:VEVENT', `UID:${s.id}@fitpro`,
    `DTSTART:${f(s.date, s.time)}`, `DTEND:${f(s.date, end)}`, `SUMMARY:${title}`,
    'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:Trening za 2 sata', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
}
export function downloadIcs(s: Session, title: string) {
  const url = URL.createObjectURL(new Blob([icsFor(s, title)], { type: 'text/calendar' }))
  Object.assign(document.createElement('a'), { href: url, download: 'trening.ics' }).click()
  URL.revokeObjectURL(url)
}
