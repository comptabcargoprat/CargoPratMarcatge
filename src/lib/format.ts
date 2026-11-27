const ZONA = 'Europe/Madrid'

/** HH:mm a Europe/Madrid. */
export function hora(iso: string | Date): string {
  return new Intl.DateTimeFormat('ca-ES', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hour12: false }).format(
    typeof iso === 'string' ? new Date(iso) : iso,
  )
}

/** Durada: «6h 30m», «45m», «2h». */
export function durada(minuts: number): string {
  const m = Math.abs(Math.round(minuts))
  const h = Math.floor(m / 60)
  const r = m % 60
  if (h && r) return `${h}h ${r}m`
  if (h) return `${h}h`
  return `${r}m`
}

/** Saldo amb signe explícit: «+1h 20m», «−45m», «0m». */
export function saldo(minuts: number): string {
  if (Math.round(minuts) === 0) return '0m'
  return `${minuts > 0 ? '+' : '−'}${durada(minuts)}`
}

export function data(iso: string): string {
  return new Intl.DateTimeFormat('ca-ES', { timeZone: ZONA, weekday: 'short', day: 'numeric', month: 'short' }).format(
    new Date(iso),
  )
}
