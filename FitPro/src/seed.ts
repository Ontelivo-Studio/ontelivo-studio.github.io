import { addDays, addMonths, DEFAULT_SETTINGS, todayStr } from './lib'
import { weekday } from './format'
import type { DB } from './types'

/** n-ti radni dan (pon–pet) posle/pre datuma. */
function workday(from: string, n: number) {
  const dir = n > 0 ? 1 : -1
  let d = from, k = 0
  while (k < Math.abs(n)) { d = addDays(d, dir); if (weekday(d) >= 1 && weekday(d) <= 5) k++ }
  return d
}
/** Poslednji dan u nedelji `dow` pre datuma. */
function lastWeekday(from: string, dow: number) {
  let d = addDays(from, -1)
  while (weekday(d) !== dow) d = addDays(d, -1)
  return d
}

export function demoData(): DB {
  const t = todayStr()
  const tue = lastWeekday(t, 2) // Marko obično trenira utorkom u 18:00
  return {
    settings: DEFAULT_SETTINGS,
    waitlist: [],
    plans: [
      { id: 'p1', name: 'Gornji deo A', exercises: [
        { name: 'Bench press', sets: 4, reps: '8' }, { name: 'Veslanje', sets: 4, reps: '10' }, { name: 'Overhead press', sets: 3, reps: '10' }] },
      { id: 'p2', name: 'Noge', exercises: [
        { name: 'Čučanj', sets: 4, reps: '8' }, { name: 'Rumunsko mrtvo dizanje', sets: 3, reps: '10' }, { name: 'Iskoraci', sets: 3, reps: '12' }] },
    ],
    clients: [
      { id: 'c1', name: 'Marko Petrović', goal: 'Mišićna masa', notes: 'Povreda ramena 2023, oprezno sa overhead.', planIds: ['p1', 'p2'],
        email: 'marko@primer.rs',
        measurements: [{ date: addDays(t, -28), weightKg: 78 }, { date: addDays(t, -7), weightKg: 79.2 }],
        membership: { type: 'package', startDate: addDays(t, -30), endDate: addMonths(t, 1), totalSessions: 10, price: 6000,
          payments: [{ id: 'y1', date: addDays(t, -30), amount: 6000, note: '' }] } },
      { id: 'c2', name: 'Ana Jovanović', goal: 'Mršavljenje', notes: '', planIds: ['p2'], email: 'ana@primer.rs',
        measurements: [{ date: addDays(t, -20), weightKg: 71 }],
        membership: { type: 'monthly', startDate: addDays(t, -25), endDate: addDays(t, 5), totalSessions: 0, price: 8000,
          payments: [{ id: 'y2', date: addDays(t, -25), amount: 5000, note: '' }] } },
    ],
    sessions: [
      { id: 's1', clientId: 'c1', date: addDays(tue, -7), time: '18:00', duration: 60, note: '', status: 'done' },
      { id: 's2', clientId: 'c1', date: tue, time: '18:00', duration: 60, note: '', status: 'done' },
      { id: 's3', clientId: 'c1', date: workday(t, 1), time: '09:00', duration: 60, note: '', status: 'planned', planId: 'p1' },
      { id: 's4', clientId: 'c2', date: workday(t, 2), time: '17:00', duration: 45, note: '', status: 'planned', planId: 'p2' },
      { id: 's6', clientId: '', date: workday(t, 3), time: '19:00', duration: 60, note: '', status: 'planned', by: 'trainer',
        title: 'Funkcionalni trening', capacity: 2, participants: ['c2'], waitlist: [], planId: 'p2' },
      { id: 's5', clientId: 'c2', date: workday(t, 4), time: '18:00', duration: 60, note: '', status: 'requested', by: 'client' },
    ],
  }
}
