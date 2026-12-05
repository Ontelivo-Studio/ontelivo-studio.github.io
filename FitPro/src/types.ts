export interface Measurement { date: string; weightKg: number }
export interface Payment { id: string; date: string; amount: number; note: string }
export interface Membership {
  type: 'monthly' | 'package'
  startDate: string
  endDate: string // monthly: važi do ovog datuma
  totalSessions: number // package: broj termina u paketu
  price: number
  payments: Payment[]
  pauses?: Pause[]
}
export interface Pause { id: string; from: string; to: string; reason: string }
export interface Client {
  id: string; name: string; goal: string; notes: string; measurements: Measurement[]
  email?: string // klijent se ovim mejlom registruje i automatski povezuje
  membership?: Membership
  planIds?: string[]
}
export type SessionStatus = 'requested' | 'planned' | 'done' | 'cancelled'
export interface Session {
  id: string; clientId: string; date: string; time: string; duration: number
  note: string; status: SessionStatus; by?: 'client' | 'trainer'; planId?: string; late?: boolean
  cancelledBy?: 'client' | 'trainer'
  // grupni trening: clientId je '', mesta = capacity
  title?: string; capacity?: number; participants?: string[]; waitlist?: string[]; lateIds?: string[]
}
export interface WaitEntry { id: string; clientId: string; date: string; time: string }
export interface Exercise { name: string; sets: number; reps: string }
export interface Plan { id: string; name: string; exercises: Exercise[] }
export interface Settings {
  workDays: number[] // 0=ned ... 6=sub
  start: string; end: string
  slot: number // minuta po terminu
  autoConfirm: boolean // klijentski termini se potvrđuju sami
  lateHours: number // otkazivanje kasnije od ovoga troši termin
  blocked: string[] // slobodni dani (godišnji, praznici)
}
export interface DB { clients: Client[]; sessions: Session[]; plans: Plan[]; settings: Settings; waitlist: WaitEntry[] }
