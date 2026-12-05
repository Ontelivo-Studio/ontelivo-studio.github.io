import type { Client, DB, Membership, Session, Settings } from './types'
import { addDays, addMonths, daysBetween, fmtCount, fmtDate, hhmm, localISO, todayStr, toMin, weekday } from './format'

export { addDays, addMonths, daysBetween, localISO, todayStr, toMin } from './format'

export const uid = () => Math.random().toString(36).slice(2, 10)

/** Trener ne može da ima dva treninga u isto vreme (otkazani se ne računaju). */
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
    if (pause) return { ...base, status: 'paused', label: `Pauzirana do ${fmtDate(pause.to)}`, remaining: 0 }
    if (left < 0) return { ...base, status: 'expired', label: `Istekla pre ${fmtCount(-left, 'dan', 'dana', 'dana')}`, remaining: 0 }
    if (left <= 7) return { ...base, status: 'expiring', label: left === 0 ? 'Ističe danas' : `Ističe za ${fmtCount(left, 'dan', 'dana', 'dana')}`, remaining: 0 }
    return { ...base, status: 'active', label: `Važi do ${fmtDate(end)}`, remaining: 0 }
  }
  const remaining = Math.max(0, m.totalSessions - used)
  if (pause) return { ...base, status: 'paused', label: `Pauzirana do ${fmtDate(pause.to)}`, remaining }
  if (remaining <= 0) return { ...base, status: 'expired', label: 'Paket potrošen', remaining: 0 }
  if (remaining <= 2) return { ...base, status: 'expiring', label: `Ostalo ${remaining} od ${m.totalSessions}`, remaining }
  return { ...base, status: 'active', label: `Ostalo ${remaining} od ${m.totalSessions}`, remaining }
}

/** Zašto klijent ne može da zakaže (pauza, istekla članarina, potrošen paket), ili null ako može. */
export function blockedReason(client: Client, info: MInfo): string | null {
  if (info.status === 'paused') return `Članarina je pauzirana do ${fmtDate(activePause(client.membership)!.to)}. Zakazivanje je moguće posle toga.`
  if (info.status !== 'expired') return null
  return client.membership?.type === 'package'
    ? 'Paket je potrošen. Javi se treneru da ga obnoviš, pa zakaži.'
    : 'Članarina je istekla. Javi se treneru da je obnoviš, pa zakaži.'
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

export interface Slot { time: string; free: boolean; taken?: Session }

/** Svi termini dana u radnom vremenu (bez prošlih); free=false ako je zauzet. */
export function daySlots(db: DB, date: string, now = new Date()): Slot[] {
  const st = db.settings
  if (!st.workDays.includes(weekday(date)) || st.blocked.includes(date)) return []
  const out: Slot[] = []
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

/** Otkazivanje individualnog treninga; prvi sa liste čekanja za to vreme dobija trening. */
export function cancelSession(db: DB, id: string, late = false, by: 'client' | 'trainer' = 'trainer'): { db: DB; promoted?: string } {
  let sessions = db.sessions.map(x => (x.id === id ? { ...x, status: 'cancelled' as const, late, cancelledBy: by } : x))
  const s = db.sessions.find(x => x.id === id)!
  const queue = db.waitlist.filter(w => w.date === s.date && w.time === s.time)
  let waitlist = db.waitlist
  let promoted: string | undefined
  const w = queue[0]
  if (w && !findConflict(sessions, { date: w.date, time: w.time, duration: db.settings.slot })) {
    sessions = [...sessions, { id: uid(), clientId: w.clientId, date: w.date, time: w.time, duration: db.settings.slot,
      note: 'Sa liste čekanja', status: db.settings.autoConfirm ? 'planned' : 'requested', by: 'client' }]
    waitlist = waitlist.filter(x => x.id !== w.id)
    promoted = w.clientId
  }
  return { db: { ...db, sessions, waitlist }, promoted }
}

/** Pomeranje: stari trening se otkazuje i novi zakazuje u jednom koraku (ili ništa, ako je novo vreme zauzeto). */
export function reschedule(db: DB, oldId: string, s: Session, late: boolean): DB {
  const after = cancelSession(db, oldId, late, 'client').db
  if (findConflict(after.sessions, s)) throw new Error('To vreme je upravo zauzeto. Izaberi drugo.')
  return { ...after, sessions: [...after.sessions, s] }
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

export const startsAt = (s: { date: string; time: string }) => new Date(`${s.date}T${s.time}`)
export const hoursUntil = (s: { date: string; time: string }, now = new Date()) =>
  (startsAt(s).getTime() - now.getTime()) / 3600000

/** Do kada je otkazivanje besplatno. */
export const cancelDeadline = (s: { date: string; time: string }, lateHours: number) =>
  new Date(startsAt(s).getTime() - lateHours * 3600000)
/** Potvrđen trening otkazan kasnije od roka troši se iz paketa (zahtev koji čeka potvrdu se ne troši). */
export const isLate = (s: Session, lateHours: number, now = new Date()) =>
  s.status === 'planned' && hoursUntil(s, now) < lateHours

/** Budući i treninzi koji su u toku, za jednog klijenta, hronološki. */
export function upcomingFor(db: DB, cid: string, now = new Date()) {
  return db.sessions
    .filter(s => attends(s, cid) && (s.status === 'planned' || s.status === 'requested')
      && startsAt(s).getTime() + s.duration * 60000 > now.getTime())
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
}

/**
 * Uobičajeni termin: dan u nedelji i sat koji je klijent imao bar dvaput.
 * Vraća prvi sledeći takav termin koji je slobodan, a da klijent tog dana već nema trening.
 */
export function habitSlot(db: DB, cid: string, now = new Date()) {
  const mine = db.sessions.filter(s => s.clientId === cid && !isGroup(s) && s.status !== 'cancelled')
  const count = new Map<string, number>()
  for (const s of mine) {
    const k = `${weekday(s.date)}|${s.time}`
    count.set(k, (count.get(k) ?? 0) + 1)
  }
  const best = [...count.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1])[0]
  if (!best) return null
  const [dow, time] = best[0].split('|')
  const today = localISO(now)
  for (let i = 0; i < 21; i++) {
    const date = addDays(today, i)
    if (weekday(date) !== Number(dow) || mine.some(s => s.date === date)) continue
    if (daySlots(db, date, now).some(x => x.time === time && x.free)) return { date, time }
  }
  return null
}

export function weekDays(offset: number, today = todayStr()) {
  const monday = addDays(today, -((weekday(today) + 6) % 7) + offset * 7)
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
