export interface Measurement { date: string; weightKg: number }
export interface Payment { id: string; date: string; amount: number; note: string }
export interface Membership {
  type: 'monthly' | 'package'
  startDate: string
  endDate: string // monthly: važi do ovog datuma
  totalSessions: number // package: broj termina u paketu
  price: number
  payments: Payment[]
}
export interface Client {
  id: string; name: string; goal: string; notes: string; measurements: Measurement[]
  membership?: Membership
}
export type SessionStatus = 'planned' | 'done' | 'cancelled'
export interface Session {
  id: string; clientId: string; date: string; time: string; duration: number
  note: string; status: SessionStatus
}
export interface Exercise { name: string; sets: number; reps: string }
export interface Plan { id: string; name: string; exercises: Exercise[] }
export interface DB { clients: Client[]; sessions: Session[]; plans: Plan[] }
