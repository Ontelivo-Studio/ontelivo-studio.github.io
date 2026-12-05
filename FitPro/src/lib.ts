import type { Client, DB, Membership, Session, Settings } from './types'

export const uid = () => Math.random().toString(36).slice(2, 10)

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
  return sessions.find(x => x.status !== 'cancelled' && x.date === c.date && toMin(x.time) < e && s < toMin(x.time) + x.duration)
}

export type MStatus = 'none' | 'active' | 'expiring' | 'expired' | 'paused'
export interface MInfo { status: MStatus; label: string; used: number; remaining: number; paid: number; debt: number }

export const isGroup = (s: Session) => s.capacity !== undefined
export const attends = (s: Session, cid: string) => s.clientId === cid || (s.participants ?? []).includes(cid)

/** Dani pauze se dodaju na kraj mesečne članarine. */
export function effectiveEnd(m: Membership) {
  const paused = (m.pauses ?? []).reduce((a, p) => a + daysBetween(p.from, p.to) + 1, 0)
  return addDays(m.endDate, paused)
}
export const activePause = (m: Membership | undefined, today = todayStr()) =>
  m?.pauses?.find(p => p.from <= today && today <= p.to)

export function membershipInfo(client: Client, sessions: Session[], today = todayStr()): MInfo {
  const m = client.membership
  if (!m) return { status: 'none', label: 'Bez članarine', used: 0, remaining: 0, paid: 0, debt: 0 }
  const paid = m.payments.reduce((a, p) => a + p.amount, 0)
  const debt = Math.max(0, m.price - paid)
  const id = client.id
  const used = sessions.filter(s => s.date >= m.startDate && (
    (s.clientId === id && (s.status === 'done' || (s.status === 'cancelled' && s.late))) ||
    (isGroup(s) && s.status === 'done' && (s.participants ?? []).includes(id)) ||
    (s.lateIds ?? []).includes(id))).length
  const base = { used, paid, debt }
  const pause = activePause(m, today)
  if (m.type === 'monthly') {
    const end = effectiveEnd(m)
    const left = daysBetween(today, end)
    if (pause) return { ...base, status: 'paused', label: `Pauzirana do ${pause.to}`, remaining: 0 }
    if (left < 0) return { ...base, status: 'expired', label: `Istekla pre ${-left} d`, remaining: 0 }
    if (left <= 7) return { ...base, status: 'expiring', label: `Ističe za ${left} d`, remaining: 0 }
    return { ...base, status: 'active', label: `Važi do ${end}`, remaining: 0 }
  }
  const remaining = m.totalSessions - used
  if (pause) return { ...base, status: 'paused', label: `Pauzirana do ${pause.to}`, remaining }
  if (remaining <= 0) return { ...base, status: 'expired', label: 'Paket potrošen', remaining: 0 }
  if (remaining <= 2) return { ...base, status: 'expiring', label: `Ostalo ${remaining} termina`, remaining }
  return { ...base, status: 'active', label: `Ostalo ${remaining}/${m.totalSessions}`, remaining }
}

export function newMembership(type: Membership['type'], price: number, total: number): Membership {
  const start = todayStr()
  return { type, startDate: start, endDate: addMonths(start, 1), totalSessions: total, price, payments: [] }
}

/** Stari podaci (done: boolean) -> status. */
export function migrate(raw: Partial<DB>): DB {
  return {
    clients: raw.clients ?? [],
    waitlist: raw.waitlist ?? [],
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

/** Svi termini dana u radnom vremenu (bez prošlih); free=false ako je zauzet. */
export function daySlots(db: DB, date: string, now = new Date()) {
  const st = db.settings
  const dow = new Date(date + 'T12:00:00').getDay()
  if (!st.workDays.includes(dow) || st.blocked.includes(date)) return []
  const out: { time: string; free: boolean; taken?: Session }[] = []
  for (let t = toMin(st.start); t + st.slot <= toMin(st.end); t += st.slot) {
    const time = hhmm(t)
    if (new Date(`${date}T${time}`) <= now) continue
    const taken = findConflict(db.sessions, { date, time, duration: st.slot })
    out.push({ time, free: !taken, taken })
  }
  return out
}
export const freeSlots = (db: DB, date: string, now = new Date()) =>
  daySlots(db, date, now).filter(s => s.free).map(s => s.time)

/** Otkazivanje individualnog termina; prvi sa liste čekanja za to vreme dobija termin. */
export function cancelSession(db: DB, id: string, late = false): { db: DB; promoted?: string } {
  let sessions = db.sessions.map(x => (x.id === id ? { ...x, status: 'cancelled' as const, late } : x))
  const s = db.sessions.find(x => x.id === id)!
  const queue = db.waitlist.filter(w => w.date === s.date && w.time === s.time)
  let waitlist = db.waitlist
  let promoted: string | undefined
  for (const w of queue) {
    if (findConflict(sessions, { date: w.date, time: w.time, duration: db.settings.slot })) break
    sessions = [...sessions, { id: uid(), clientId: w.clientId, date: w.date, time: w.time, duration: db.settings.slot,
      note: 'Sa liste čekanja', status: db.settings.autoConfirm ? 'planned' : 'requested', by: 'client' }]
    waitlist = waitlist.filter(x => x.id !== w.id)
    promoted = w.clientId
    break
  }
  return { db: { ...db, sessions, waitlist }, promoted }
}

export function joinGroup(db: DB, sid: string, cid: string): DB {
  return { ...db, sessions: db.sessions.map(s => {
    if (s.id !== sid || attends(s, cid) || (s.waitlist ?? []).includes(cid)) return s
    const p = s.participants ?? []
    return p.length < (s.capacity ?? 0) ? { ...s, participants: [...p, cid] } : { ...s, waitlist: [...(s.waitlist ?? []), cid] }
  }) }
}

/** Odjava sa grupnog; prvi sa liste čekanja ulazi na oslobođeno mesto. */
export function leaveGroup(db: DB, sid: string, cid: string, late = false): DB {
  return { ...db, sessions: db.sessions.map(s => {
    if (s.id !== sid) return s
    const wl = (s.waitlist ?? []).filter(x => x !== cid)
    let p = (s.participants ?? []).filter(x => x !== cid)
    const wasIn = p.length !== (s.participants ?? []).length
    let rest = wl
    if (wasIn && wl.length) { p = [...p, wl[0]]; rest = wl.slice(1) }
    return { ...s, participants: p, waitlist: rest, lateIds: late && wasIn ? [...(s.lateIds ?? []), cid] : s.lateIds }
  }) }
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
