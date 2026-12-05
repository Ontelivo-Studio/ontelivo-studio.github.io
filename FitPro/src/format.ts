/** Datumi su stringovi 'YYYY-MM-DD' u lokalnom vremenu. Sve što korisnik čita piše se na srpskom (latinica). */

export function localISO(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
export const todayStr = () => localISO(new Date())
const at = (date: string) => new Date(date + 'T12:00:00')
export function addDays(date: string, n: number) {
  const d = at(date); d.setDate(d.getDate() + n); return localISO(d)
}
export function addMonths(date: string, n: number) {
  const d = at(date); d.setMonth(d.getMonth() + n); return localISO(d)
}
export const daysBetween = (a: string, b: string) => Math.round((at(b).getTime() - at(a).getTime()) / 86400000)
export const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
export const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
export const weekday = (date: string) => at(date).getDay()

const WD = ['nedelja', 'ponedeljak', 'utorak', 'sreda', 'četvrtak', 'petak', 'subota']
const WDS = ['ned', 'pon', 'uto', 'sre', 'čet', 'pet', 'sub']
const MON = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'avg', 'sep', 'okt', 'nov', 'dec']
const MONL = ['januar', 'februar', 'mart', 'april', 'maj', 'jun', 'jul', 'avgust', 'septembar', 'oktobar', 'novembar', 'decembar']

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Srpska množina: 1 trening, 2 treninga, 5 treninga (21 trening, 12 treninga…). */
export function plural(n: number, one: string, few: string, many: string) {
  const a = Math.abs(n) % 100, b = a % 10
  if (b === 1 && a !== 11) return one
  if (b >= 2 && b <= 4 && (a < 12 || a > 14)) return few
  return many
}
export const fmtCount = (n: number, one: string, few: string, many: string) => `${n} ${plural(n, one, few, many)}`
export const fmtDays = (n: number) => fmtCount(n, 'dan', 'dana', 'dana')

export const wdShort = (date: string) => WDS[at(date).getDay()]
export const wdLong = (date: string) => WD[at(date).getDay()]
export const dayOfMonth = (date: string) => at(date).getDate()
export const monthLong = (date: string) => cap(MONL[at(date).getMonth()])

/** "7. dec", uz godinu ako nije tekuća: "7. dec 2027." */
export function fmtDate(date: string) {
  const d = at(date)
  const y = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}.` : ''
  return `${d.getDate()}. ${MON[d.getMonth()]}${y}`
}
/** "pon, 7. dec" */
export const fmtDay = (date: string) => `${wdShort(date)}, ${fmtDate(date)}`
/** "Danas, subota 5. dec" · "Sutra, ponedeljak 7. dec" · "Utorak, 8. dec" */
export function fmtDayLong(date: string, today = todayStr()) {
  if (date === today) return `Danas, ${wdLong(date)} ${fmtDate(date)}`
  if (date === addDays(today, 1)) return `Sutra, ${wdLong(date)} ${fmtDate(date)}`
  return `${cap(wdLong(date))}, ${fmtDate(date)}`
}
/** Trenutak u vremenu, kratko: "danas u 18:00" · "sutra u 09:00" · "ned 6. dec u 09:00" */
export function fmtWhen(t: Date, now = new Date()) {
  const date = localISO(t), time = hhmm(t.getHours() * 60 + t.getMinutes())
  const today = localISO(now)
  if (date === today) return `danas u ${time}`
  if (date === addDays(today, 1)) return `sutra u ${time}`
  return `${wdShort(date)} ${fmtDate(date)} u ${time}`
}

/** "3.000 din" */
export const fmtMoney = (n: number) => `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')} din`
/** "79,2 kg" */
export const fmtKg = (n: number) => `${String(Math.round(n * 10) / 10).replace('.', ',')} kg`
