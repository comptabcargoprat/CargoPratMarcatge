import { useSyncExternalStore } from 'react'

// Mode clar/fosc de la consola del formador (l'alumne ja és sempre fosc). Es recorda al navegador.
export type Mode = 'clar' | 'fosc'
const CLAU = 'cpm.mode'

function llegeix(): Mode {
  try { return localStorage.getItem(CLAU) === 'fosc' ? 'fosc' : 'clar' } catch { return 'clar' }
}
let mode: Mode = llegeix()
const oients = new Set<() => void>()
const aplica = () => { document.documentElement.dataset.mode = mode }
aplica() // abans del primer pintat: sense parpelleig

export function posaMode(m: Mode) {
  mode = m
  try { localStorage.setItem(CLAU, m) } catch { /* no es recorda */ }
  aplica()
  oients.forEach((f) => f())
}

export function useMode(): Mode {
  return useSyncExternalStore((f) => { oients.add(f); return () => { oients.delete(f) } }, () => mode)
}
