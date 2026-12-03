// Dates com a cadenes «AAAA-MM-DD» (sense zona horària): cap conversió a Date local.
const p2 = (n: number) => String(n).padStart(2, '0')

export const iso = (a: number, m: number, d: number) => `${a}-${p2(m)}-${p2(d)}`
export const diesDelMes = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate()
/** Dia de la setmana ISO: 1 = dilluns … 7 = diumenge. */
export const dowIso = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`).getUTCDay()
  return d === 0 ? 7 : d
}
export const parteData = (s: string) => {
  const [a, m, d] = s.split('-').map(Number)
  return { a, m, d }
}
export const sumaDies = (s: string, n: number) => {
  const d = new Date(`${s}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
export const avuiIso = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())

export const dataCurta = (s: string) =>
  new Intl.DateTimeFormat('ca-ES', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${s}T00:00:00Z`))
export const dataLlarga = (s: string) =>
  new Intl.DateTimeFormat('ca-ES', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${s}T00:00:00Z`))
export const nomMes = (a: number, m: number) => {
  const t = new Intl.DateTimeFormat('ca-ES', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(Date.UTC(a, m - 1, 1)))
  return t.charAt(0).toUpperCase() + t.slice(1)
}
export const MESOS = Array.from({ length: 12 }, (_, i) =>
  new Intl.DateTimeFormat('ca-ES', { timeZone: 'UTC', month: 'long' }).format(new Date(Date.UTC(2026, i, 1))),
)
/** Dies de la setmana, dilluns primer. */
export const DIES_CURTS = ['dl', 'dt', 'dc', 'dj', 'dv', 'ds', 'dg']
export const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : '')
export const diesEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000)

/** Dia «AAAA-MM-DD» + hora «HH:MM» (hora de Madrid) → instant ISO UTC, per enviar-lo a l'API. */
export function momentMadrid(dia: string, hhmm: string): string {
  const [a, m, d] = dia.split('-').map(Number)
  const [h, mi] = hhmm.split(':').map(Number)
  const guess = Date.UTC(a, m - 1, d, h, mi)
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Madrid', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
  const desfasament = (t: number) => {
    const p = fmt.formatToParts(new Date(t))
    const g = (k: string) => Number(p.find((x) => x.type === k)?.value)
    return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute')) - t
  }
  let t = guess - desfasament(guess)
  t = guess - desfasament(t)
  return new Date(t).toISOString()
}
