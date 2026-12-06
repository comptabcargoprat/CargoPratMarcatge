// TEMA-NOU · Prova d'estètica: alterna entre l'estètica actual i la nova sense tocar la funcionalitat.
// L'atribut data-tema de <html> activa src/tema.nou.css; sense «nou» es veu exactament l'estètica d'abans.
import { useSyncExternalStore } from 'react'

export type Estetica = 'actual' | 'nou' | 'vidre' | 'guia'
export type ModeGuia = 'clar' | 'fosc'
const CLAU = 'cpm.estetica'
const CLAU_VISIBLE = 'cpm.estetica.visible'
const CLAU_MODE = 'cpm.estetica.mode'

function llegeix(clau: string): string | null {
  try { return localStorage.getItem(clau) } catch { return null }
}
function desa(clau: string, valor: string | null) {
  try { if (valor === null) localStorage.removeItem(clau); else localStorage.setItem(clau, valor) } catch { /* sense emmagatzematge: no es recorda */ }
}

// El botó només apareix al navegador on s'ha obert l'app amb ?estetica (i es pot amagar amb ?estetica=off):
// així els alumnes mai veuen la prova ni el botó, i tothom comença amb l'estètica actual.
const param = new URLSearchParams(window.location.search).get('estetica')
if (param === 'off') { desa(CLAU_VISIBLE, null); desa(CLAU, null) }
else if (param !== null) desa(CLAU_VISIBLE, '1')

export const botoVisible = llegeix(CLAU_VISIBLE) === '1'
const desada = llegeix(CLAU)
let actual: Estetica = botoVisible && (desada === 'nou' || desada === 'vidre' || desada === 'guia') ? desada : 'actual'
const oients = new Set<() => void>()

// Mode clar/fosc de l'estètica «guia» (només afecta la consola; l'alumne ja és fosc).
let mode: ModeGuia = llegeix(CLAU_MODE) === 'fosc' ? 'fosc' : 'clar'

function aplica() {
  document.documentElement.dataset.tema = actual
  document.documentElement.dataset.mode = mode
}
aplica() // abans del primer pintat: sense parpelleig

export function posaEstetica(e: Estetica) {
  actual = e
  desa(CLAU, e)
  aplica()
  oients.forEach((f) => f())
}

export function posaMode(m: ModeGuia) {
  mode = m
  desa(CLAU_MODE, m)
  aplica()
  oients.forEach((f) => f())
}

export function useModeGuia(): ModeGuia {
  return useSyncExternalStore(
    (f) => { oients.add(f); return () => { oients.delete(f) } },
    () => mode,
  )
}
export const useGuia = () => useEstetica() === 'guia'

export function useEstetica(): Estetica {
  return useSyncExternalStore(
    (f) => { oients.add(f); return () => { oients.delete(f) } },
    () => actual,
  )
}
// «Nou» = qualsevol de les dues estètiques noves (comparteixen icones Lucide, il·lustracions i barres segmentades).
export const useTemaNou = () => useEstetica() !== 'actual'
