import { ca } from '../i18n/ca'
import { durada } from '../lib/format'
import { CATALEG, formata, titolColumna, type Config, type Def, type Entitat, type GraficCfg } from './informeCatalog'
import type { To } from '../ui/Grafics'

const g = ca.generador
export type Fila = Record<string, unknown>
export type PartGrafic = { etiqueta: string; valor: number; text: string; to: To }
export type GraficCalc = { titol: string; tipus: GraficCfg['tipus']; parts: PartGrafic[]; total: number; totalText: string; retallat: boolean; resum: string }

const TONS: To[] = ['brand', 'navy', 'orange', 'accent', 'ok', 'gris']
const MAX_PASTIS = 6
const MAX_BARRES = 12
const MAX_DIES = 31

/** Columnes per les quals es pot agrupar: tot el que no sigui confidencial (el PIN mai surt als gràfics). */
export const esAgrupable = (d: Def) => !d.sensible
/** Columnes que es poden sumar o fer-ne la mitjana: durades i percentatges, i recomptes (no el número d'alumne). Cap saldo: pot ser negatiu. */
export const esMesura = (d: Def) => d.tipus === 'durada' || d.tipus === 'pct' || (d.tipus === 'num' && d.clau !== 'num')

export const agrupables = (e: Entitat) => CATALEG[e].filter(esAgrupable)
export const mesurables = (e: Entitat) => CATALEG[e].filter(esMesura)

const minuscula = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s)
const de = (s: string) => (/^[aeiouàèéíòóúh]/i.test(s) ? `d'${s}` : `de ${s}`)

/** Columnes que cal demanar al servidor perquè els gràfics funcionin encara que la taula no les mostri. */
export function columnesGrafics(grafics: GraficCfg[]): string[] {
  const s = new Set<string>()
  for (const x of grafics) { s.add(x.agrupa); if (x.columna) s.add(x.columna) }
  return [...s]
}

/** Un gràfic és vàlid si les seves columnes existeixen al catàleg de l'entitat. */
export function graficValid(e: Entitat, x: GraficCfg): boolean {
  const a = CATALEG[e].find((c) => c.clau === x.agrupa)
  if (!a || !esAgrupable(a)) return false
  if (x.mesura === 'comptar') return true
  const m = CATALEG[e].find((c) => c.clau === x.columna)
  return !!m && esMesura(m)
}

export function titolGrafic(e: Entitat, x: GraficCfg): string {
  const a = minuscula(titolColumna(e, x.agrupa))
  const nom = (c?: string) => minuscula(titolColumna(e, c ?? ''))
  const m = x.mesura === 'comptar' ? g.entitats[e] : x.mesura === 'suma' ? `Suma ${de(nom(x.columna))}` : `Mitjana ${de(nom(x.columna))}`
  return g.graficTitol(m, a)
}

const mes = (s: string) => `${s.slice(5, 7)}/${s.slice(0, 4)}`
const dia = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`

export function calculaGrafic(e: Entitat, x: GraficCfg, files: Fila[]): GraficCalc | null {
  if (!graficValid(e, x)) return null
  const defA = CATALEG[e].find((c) => c.clau === x.agrupa)!
  const defM = x.mesura === 'comptar' ? null : CATALEG[e].find((c) => c.clau === x.columna)!
  const esData = defA.tipus === 'data' || defA.tipus === 'dataHora'

  // Etiqueta de cada fila: a les dates, per dia si n'hi ha pocs i per mes si n'hi ha molts
  const claus = files.map((f) => {
    const v = f[x.agrupa]
    return v === null || v === undefined || v === '' ? '' : String(v)
  })
  let nivell = 10
  if (esData) {
    const dies = new Set(claus.filter(Boolean).map((c) => c.slice(0, 10)))
    nivell = dies.size > MAX_DIES ? 7 : 10
  }
  const grups = new Map<string, { n: number; suma: number; q: number }>()
  files.forEach((f, i) => {
    const clau = esData ? claus[i].slice(0, nivell) : claus[i]
    const gr = grups.get(clau) ?? { n: 0, suma: 0, q: 0 }
    gr.n += 1
    if (defM) {
      const v = f[defM.clau]
      if (v !== null && v !== undefined && v !== '' && !Number.isNaN(Number(v))) { gr.suma += Number(v); gr.q += 1 }
    }
    grups.set(clau, gr)
  })

  const valorDe = (gr: { n: number; suma: number; q: number }) =>
    x.mesura === 'comptar' ? gr.n : x.mesura === 'suma' ? gr.suma : gr.q > 0 ? gr.suma / gr.q : 0
  const textDe = (v: number): string => {
    if (x.mesura === 'comptar') return String(v)
    const t = defM!.tipus
    const arrodonit = Math.round(v * 10) / 10
    if (t === 'durada') return durada(Math.round(v))
    if (t === 'pct') return `${arrodonit}%`
    return String(arrodonit)
  }
  const etiquetaDe = (clau: string): string => {
    if (clau === '') return ca.taula.buit
    if (esData) return nivell === 7 ? mes(clau) : dia(clau)
    return formata(defA.tipus, defA.tipus === 'bool' ? clau === 'true' : clau) || ca.taula.buit
  }

  let llista = [...grups.entries()].map(([clau, gr]) => ({ clau, etiqueta: etiquetaDe(clau), valor: valorDe(gr) }))
  if (!llista.length) return { titol: titolGrafic(e, x), tipus: x.tipus, parts: [], total: 0, totalText: '0', retallat: false, resum: titolGrafic(e, x) }
  let retallat = false
  if (esData) {
    llista.sort((a, b) => a.clau.localeCompare(b.clau))
  } else {
    llista.sort((a, b) => b.valor - a.valor || a.etiqueta.localeCompare(b.etiqueta, 'ca'))
    const max = x.tipus === 'barres' ? MAX_BARRES : MAX_PASTIS
    if (llista.length > max) {
      const resta = llista.slice(max - 1)
      const altres = { clau: '__altres', etiqueta: g.graficAltres, valor: x.mesura === 'mitjana' ? 0 : resta.reduce((s, r) => s + r.valor, 0) }
      llista = x.mesura === 'mitjana' ? llista.slice(0, max) : [...llista.slice(0, max - 1), altres]
      retallat = true
    }
  }
  // Etiquetes úniques (dues claus poden donar el mateix text)
  const vistes = new Map<string, number>()
  const parts: PartGrafic[] = llista.map((r, i) => {
    const n = (vistes.get(r.etiqueta) ?? 0) + 1
    vistes.set(r.etiqueta, n)
    return { etiqueta: n > 1 ? `${r.etiqueta} (${n})` : r.etiqueta, valor: r.valor, text: textDe(r.valor), to: r.clau === '__altres' ? 'gris' : x.tipus === 'barres' ? 'brand' : TONS[i % TONS.length] }
  })
  // Les mitjanes no se sumen: no hi ha total ni percentatges coherents
  const total = x.mesura === 'mitjana' ? 0 : parts.reduce((s, p) => s + p.valor, 0)
  const titol = titolGrafic(e, x)
  return { titol, tipus: x.tipus, parts, total, totalText: x.mesura === 'mitjana' ? '' : textDe(total), retallat, resum: `${titol}: ${parts.map((p) => `${p.etiqueta} ${p.text}`).join(', ')}` }
}

/** Només els gràfics vàlids i calculables de la configuració. */
export function calculaGrafics(c: Pick<Config, 'entitat' | 'grafics'>, files: Fila[]): GraficCalc[] {
  return c.grafics.map((x) => calculaGrafic(c.entitat, x, files)).filter((x): x is GraficCalc => x !== null)
}
