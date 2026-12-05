export interface Measurement { date: string; weightKg: number }
export interface Client {
  id: string; name: string; goal: string; notes: string; measurements: Measurement[]
}
export interface Session {
  id: string; clientId: string; date: string; time: string; note: string; done: boolean
}
export interface Exercise { name: string; sets: number; reps: string }
export interface Plan { id: string; name: string; exercises: Exercise[] }
export interface DB { clients: Client[]; sessions: Session[]; plans: Plan[] }
