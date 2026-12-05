import { addDays, addMonths, DEFAULT_SETTINGS, todayStr } from './lib'
import type { DB } from './types'

export function demoData(): DB {
  const t = todayStr()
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
        measurements: [{ date: addDays(t, -28), weightKg: 78 }, { date: addDays(t, -7), weightKg: 79.2 }],
        membership: { type: 'package', startDate: addDays(t, -30), endDate: addMonths(t, 1), totalSessions: 10, price: 6000,
          payments: [{ id: 'y1', date: addDays(t, -30), amount: 6000, note: '' }] } },
      { id: 'c2', name: 'Ana Jovanović', goal: 'Mršavljenje', notes: '', planIds: ['p2'],
        measurements: [{ date: addDays(t, -20), weightKg: 71 }],
        membership: { type: 'monthly', startDate: addDays(t, -25), endDate: addDays(t, 5), totalSessions: 0, price: 8000,
          payments: [{ id: 'y2', date: addDays(t, -25), amount: 5000, note: '' }] } },
    ],
    sessions: [
      { id: 's1', clientId: 'c1', date: addDays(t, -14), time: '09:00', duration: 60, note: '', status: 'done' },
      { id: 's2', clientId: 'c1', date: addDays(t, -7), time: '09:00', duration: 60, note: '', status: 'done' },
      { id: 's3', clientId: 'c1', date: addDays(t, 1), time: '09:00', duration: 60, note: 'Gornji deo A', status: 'planned' },
      { id: 's4', clientId: 'c2', date: addDays(t, 2), time: '17:00', duration: 45, note: '', status: 'planned' },
      { id: 's6', clientId: '', date: addDays(t, 3), time: '19:00', duration: 60, note: '', status: 'planned', by: 'trainer',
        title: 'Funkcionalni trening', capacity: 2, participants: ['c2'], waitlist: [], planId: 'p2' },
      { id: 's5', clientId: 'c2', date: addDays(t, 4), time: '18:00', duration: 60, note: 'Predlog klijenta', status: 'requested', by: 'client' },
    ],
  }
}
