import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { ca } from '../i18n/ca'
import { Button } from './Button'
import { Icona } from './Icona'
import { Modal } from './Modal'
import { MotorImpressio, type DadesImp } from './Impressio'

/**
 * `valor`  = text que es mostra (cerca i valors del filtre).
 * `ordre`  = clau per ordenar quan no coincideix amb el text (dates, durades, números…).
 * Sense `valor` la columna no es pot ordenar ni filtrar.
 */
export type Columna<T> = {
  clau: string; titol: string; cel: (f: T) => ReactNode; dreta?: boolean
  valor?: (f: T) => string | number | null | undefined
  ordre?: (f: T) => string | number | null | undefined
}

type Ordre = { clau: string; dir: 'asc' | 'desc' } | null
const cmp = new Intl.Collator('ca', { numeric: true, sensitivity: 'base' })
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const BUIT = '\u0000buit'
const txt = (v: string | number | null | undefined) => (v === null || v === undefined || v === '' ? BUIT : String(v))

function compara(a: string | number | null | undefined, b: string | number | null | undefined): number {
  const na = a === null || a === undefined || a === ''
  const nb = b === null || b === undefined || b === ''
  if (na || nb) return na === nb ? 0 : na ? 1 : -1 // els buits sempre al final
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return cmp.compare(String(a), String(b))
}

/** Llista de valors amb caselles (com el filtre d'Excel): «tria-ho tot», cerca dins la llista i valors amb recompte. */
function FiltreValors({ valors, triats, onCanvi }: { valors: { v: string; n: number }[]; triats: Set<string> | undefined; onCanvi: (s: Set<string> | undefined) => void }) {
  const [q, setQ] = useState('')
  const visibles = valors.filter((x) => norm(x.v === BUIT ? ca.taula.buit : x.v).includes(norm(q)))
  const tot = !triats
  const marcat = (v: string) => tot || triats.has(v)
  const alterna = (v: string) => {
    const base = new Set(tot ? valors.map((x) => x.v) : triats)
    if (base.has(v)) base.delete(v)
    else base.add(v)
    onCanvi(base.size === valors.length ? undefined : base)
  }
  const totsVisibles = visibles.length > 0 && visibles.every((x) => marcat(x.v))
  const alternaVisibles = () => {
    const base = new Set(tot ? valors.map((x) => x.v) : triats)
    visibles.forEach((x) => (totsVisibles ? base.delete(x.v) : base.add(x.v)))
    onCanvi(base.size === valors.length ? undefined : base)
  }
  return (
    <div className="grid gap-2">
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={ca.taula.cercaValors} aria-label={ca.taula.cercaValors} className="min-h-9 w-full rounded-xl border border-vora bg-fons px-3 text-[13px]" />
      <div className="max-h-52 overflow-y-auto rounded-xl border border-vora p-1">
        <label className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-[13px] font-semibold hover:bg-elevat">
          <input type="checkbox" checked={totsVisibles} onChange={alternaVisibles} className="h-4 w-4" />
          {q ? ca.taula.triaResultats : ca.taula.triaTot}
        </label>
        {visibles.map((x) => (
          <label key={x.v} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-[13px] hover:bg-elevat">
            <input type="checkbox" checked={marcat(x.v)} onChange={() => alterna(x.v)} className="h-4 w-4" />
            <span className="min-w-0 flex-1 truncate">{x.v === BUIT ? ca.taula.buit : x.v}</span>
            <span className="text-[12px] text-text2">{x.n}</span>
          </label>
        ))}
        {visibles.length === 0 ? <p className="px-2 py-2 text-[13px] text-text2">{ca.taula.capValor}</p> : null}
      </div>
    </div>
  )
}

function MenuColumna({ titol, ordre, onOrdre, valors, triats, onFiltre, ancora, onTanca }: {
  titol: string; ordre: 'asc' | 'desc' | null; onOrdre: (d: 'asc' | 'desc' | null) => void
  valors: { v: string; n: number }[]; triats: Set<string> | undefined; onFiltre: (s: Set<string> | undefined) => void
  ancora: DOMRect; onTanca: () => void
}) {
  const caixa = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const clic = (e: PointerEvent) => { if (caixa.current && !caixa.current.contains(e.target as Node)) onTanca() }
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onTanca() }
    const tanca = () => onTanca()
    document.addEventListener('pointerdown', clic)
    document.addEventListener('keydown', tecla)
    window.addEventListener('resize', tanca)
    return () => { document.removeEventListener('pointerdown', clic); document.removeEventListener('keydown', tecla); window.removeEventListener('resize', tanca) }
  }, [onTanca])
  const W = 272
  // S'alinea a l'esquerra de la columna; si no hi cap, a la dreta. I no es surt per sota de la pantalla.
  const left = Math.max(8, ancora.left + W + 8 > window.innerWidth ? ancora.right - W : ancora.left - 8)
  const top = Math.max(8, Math.min(ancora.bottom + 6, window.innerHeight - 440))
  return (
    <div ref={caixa} role="dialog" aria-label={`${ca.taula.ordenaFiltra}: ${titol}`} className="cp-popover fixed z-[70] grid gap-3 p-3 text-left" style={{ left, top, width: W, position: 'fixed', maxHeight: window.innerHeight - top - 8, overflowY: 'auto' }} data-ui="menu-columna">
      <div className="grid gap-1">
        <button type="button" className={`cp-opcio-menu ${ordre === 'asc' ? 'is-actiu' : ''}`} onClick={() => onOrdre(ordre === 'asc' ? null : 'asc')}><Icona nom="ordenaAsc" className="h-4 w-4" />{ca.taula.ordenaAsc}</button>
        <button type="button" className={`cp-opcio-menu ${ordre === 'desc' ? 'is-actiu' : ''}`} onClick={() => onOrdre(ordre === 'desc' ? null : 'desc')}><Icona nom="ordenaDesc" className="h-4 w-4" />{ca.taula.ordenaDesc}</button>
      </div>
      <hr className="border-vora" />
      <FiltreValors valors={valors} triats={triats} onCanvi={onFiltre} />
      <div className="flex items-center justify-between gap-2">
        <button type="button" disabled={!triats} onClick={() => onFiltre(undefined)} className="text-[13px] font-semibold text-enllac disabled:opacity-40">{ca.taula.netejaFiltre}</button>
        <Button mida="petit" onClick={onTanca}>{ca.taula.fet}</Button>
      </div>
    </div>
  )
}

/** Taula a escriptori, targetes a mòbil. Cada taula té cerca pròpia i, a cada columna, ordre i filtre per valors (com a Excel). */
/** `imprimible`: afegeix el botó «Imprimeix», que imprimeix exactament el que es veu (cerca, filtres i ordre inclosos). */
export type Imprimible = { titol: string; subtitol?: string; confidencial?: boolean; /** Gràfics que s'imprimeixen abans de la taula (opcional). */ grafics?: ReactNode }

export function DataTable<T>({ columnes, files, id, cerca = true, etiqueta, imprimible, accionsBarra }: { columnes: Columna<T>[]; files: T[]; id: (f: T) => string; cerca?: boolean; etiqueta?: string; imprimible?: Imprimible; accionsBarra?: (visibles: T[]) => ReactNode }) {
  const idCerca = useId()
  const [q, setQ] = useState('')
  const [ordre, setOrdre] = useState<Ordre>(null)
  const [filtres, setFiltres] = useState<Record<string, Set<string> | undefined>>({})
  const [menu, setMenu] = useState<{ clau: string; rect: DOMRect } | null>(null)
  const [filtresMobil, setFiltresMobil] = useState(false)
  const [imp, setImp] = useState<DadesImp | null>(null)

  const filtrables = columnes.filter((c) => c.valor)

  // Files que passen els filtres de les altres columnes (per al recompte dels valors de cada columna)
  const passa = (f: T, excepte?: string) => filtrables.every((c) => {
    const s = filtres[c.clau]
    return c.clau === excepte || !s || s.has(txt(c.valor?.(f)))
  })

  const valorsDe = useMemo(() => {
    const r: Record<string, { v: string; n: number }[]> = {}
    for (const c of filtrables) {
      const m = new Map<string, number>()
      files.filter((f) => passa(f, c.clau)).forEach((f) => { const k = txt(c.valor?.(f)); m.set(k, (m.get(k) ?? 0) + 1) })
      // també es mostren els valors ja triats que han quedat a zero, perquè es puguin desmarcar
      filtres[c.clau]?.forEach((k) => { if (!m.has(k)) m.set(k, 0) })
      r[c.clau] = [...m.entries()].map(([v, n]) => ({ v, n })).sort((a, b) => compara(a.v === BUIT ? null : a.v, b.v === BUIT ? null : b.v))
    }
    return r
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, filtres, columnes])

  const visibles = useMemo(() => {
    const tokens = norm(q).split(/\s+/).filter(Boolean)
    let r = files.filter((f) => passa(f))
    if (tokens.length) {
      r = r.filter((f) => {
        const text = norm(filtrables.map((c) => String(c.valor?.(f) ?? '')).join(' '))
        return tokens.every((t) => text.includes(t))
      })
    }
    const col = ordre ? columnes.find((c) => c.clau === ordre.clau) : null
    if (col && ordre) {
      const clau = (f: T) => (col.ordre ? col.ordre(f) : col.valor?.(f))
      r = [...r].sort((a, b) => (ordre.dir === 'asc' ? 1 : -1) * compara(clau(a), clau(b)))
    }
    return r
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, q, ordre, filtres, columnes])

  const nFiltres = Object.values(filtres).filter(Boolean).length
  const netejaTot = () => { setQ(''); setFiltres({}); setOrdre(null) }
  const posaFiltre = (clau: string, s: Set<string> | undefined) => setFiltres((p) => ({ ...p, [clau]: s }))

  const obreImpressio = () => {
    if (!imprimible) return
    const cols = filtrables
    const parts: string[] = []
    if (q.trim()) parts.push(ca.impressio.cercaText(q.trim()))
    for (const c of cols) {
      const sel = filtres[c.clau]
      if (!sel) continue
      const v = [...sel].map((x) => (x === BUIT ? ca.taula.buit : x))
      parts.push(`${c.titol} = ${v.slice(0, 3).join(', ')}${v.length > 3 ? ` ${ca.impressio.mes(v.length - 3)}` : ''}`)
    }
    const colOrdre = ordre ? columnes.find((c) => c.clau === ordre.clau) : null
    if (colOrdre && ordre) parts.push(ca.impressio.ordenat(colOrdre.titol, ordre.dir))
    const subFiltres = parts.length ? ca.impressio.filtres(parts.join(' · ')) : ''
    setImp({
      titol: imprimible.titol,
      subtitol: [imprimible.subtitol, subFiltres].filter(Boolean).join(' · '),
      confidencial: imprimible.confidencial,
      columnes: cols.map((c) => ({ clau: c.clau, titol: c.titol, dreta: c.dreta })),
      files: visibles.map((f) => cols.map((c) => { const v = c.valor?.(f); return v === null || v === undefined ? '' : String(v) })),
    })
  }

  const barra = (
    <div className="no-imprimir flex flex-wrap items-center gap-2" data-ui="barra-taula">
      {cerca ? (
        <div className="cp-cerca-taula">
          <Icona nom="cerca" className="h-4 w-4 shrink-0 text-text2" />
          <input id={idCerca} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={ca.taula.cerca} aria-label={etiqueta ? `${ca.taula.cerca} · ${etiqueta}` : ca.taula.cerca} />
        </div>
      ) : null}
      <span className="text-[13px] text-text2" aria-live="polite">{visibles.length === files.length ? ca.taula.files(files.length) : ca.taula.filesDe(visibles.length, files.length)}</span>
      {q || nFiltres > 0 || ordre ? <button type="button" onClick={netejaTot} className="text-[13px] font-semibold text-enllac">{ca.taula.netejaTot}</button> : null}
      {imprimible ? <Button variant="secundari" mida="petit" disabled={visibles.length === 0 || filtrables.length === 0} onClick={obreImpressio}><Icona nom="imprimeix" className="mr-1.5 h-4 w-4" />{ca.taula.imprimeix}</Button> : null}
      {accionsBarra ? accionsBarra(visibles) : null}
      <span className="ml-auto flex items-center gap-2 md:hidden">
        <select aria-label={ca.taula.ordenaPer} className="camp-select compacte min-h-9 rounded-xl border border-vora bg-fons text-[13px]" value={ordre ? `${ordre.clau}|${ordre.dir}` : ''}
          onChange={(e) => { const [c, d] = e.target.value.split('|'); setOrdre(c ? { clau: c, dir: d as 'asc' | 'desc' } : null) }}>
          <option value="">{ca.taula.ordenaPer}</option>
          {filtrables.flatMap((c) => [<option key={`${c.clau}a`} value={`${c.clau}|asc`}>{c.titol} ↑</option>, <option key={`${c.clau}d`} value={`${c.clau}|desc`}>{c.titol} ↓</option>])}
        </select>
        {filtrables.length > 0 ? <Button variant="secundari" mida="petit" onClick={() => setFiltresMobil(true)}><Icona nom="filtre" className="h-4 w-4" />{ca.taula.filtres}{nFiltres ? ` (${nFiltres})` : ''}</Button> : null}
      </span>
    </div>
  )

  return (
    <div className="grid gap-3">
      {files.length > 1 || cerca ? barra : null}
      {visibles.length === 0 && files.length > 0 ? <p className="rounded-2xl border border-dashed border-vora p-6 text-center text-text2">{ca.taula.capResultat}</p> : null}
      <div className={`hidden overflow-x-auto rounded-2xl border border-vora bg-targeta ${visibles.length ? 'md:block' : ''}`}>
        <table className="w-full border-collapse text-[15px]">
          <thead>
            <tr className="border-b border-vora bg-elevat text-left text-[13px] text-text2">
              {columnes.map((c) => {
                const actiuOrdre = ordre?.clau === c.clau ? ordre.dir : null
                const filtrat = !!filtres[c.clau]
                return (
                  <th key={c.clau} scope="col" aria-sort={actiuOrdre ? (actiuOrdre === 'asc' ? 'ascending' : 'descending') : undefined} className={`px-4 py-2.5 font-semibold ${c.dreta ? 'text-right' : ''}`}>
                    <span className={`inline-flex items-center gap-1 ${c.dreta ? 'flex-row-reverse' : ''}`}>
                      {c.titol}
                      {c.valor ? (
                        <button
                          type="button" className={`cp-fletxa-columna ${actiuOrdre || filtrat ? 'is-actiu' : ''}`} aria-haspopup="dialog" aria-expanded={menu?.clau === c.clau}
                          aria-label={`${ca.taula.ordenaFiltra}: ${c.titol}`}
                          onClick={(e) => setMenu(menu?.clau === c.clau ? null : { clau: c.clau, rect: e.currentTarget.getBoundingClientRect() })}
                        >
                          {actiuOrdre ? <Icona nom={actiuOrdre === 'asc' ? 'ordenaAsc' : 'ordenaDesc'} className="h-3.5 w-3.5" /> : null}
                          {filtrat ? <Icona nom="filtre" className="h-3.5 w-3.5" /> : null}
                          <Icona nom="baixa" className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </span>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {visibles.map((f) => (
              <tr key={id(f)} className="border-b border-vora last:border-0">
                {columnes.map((c) => <td key={c.clau} className={`px-4 py-3 ${c.dreta ? 'text-right' : ''}`}>{c.cel(f)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="grid gap-3 md:hidden">
        {visibles.map((f) => (
          <li key={id(f)} className="rounded-2xl border border-vora bg-targeta p-4">
            <dl className="grid gap-2">
              {columnes.map((c) => (
                <div key={c.clau} className="flex items-baseline justify-between gap-4">
                  <dt className="text-[13px] text-text2">{c.titol}</dt>
                  <dd className="text-right">{c.cel(f)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>

      {menu ? (() => {
        const c = columnes.find((x) => x.clau === menu.clau)
        if (!c) return null
        return (
          <MenuColumna
            titol={c.titol} ordre={ordre?.clau === c.clau ? ordre.dir : null}
            onOrdre={(d) => setOrdre(d ? { clau: c.clau, dir: d } : null)}
            valors={valorsDe[c.clau] ?? []} triats={filtres[c.clau]} onFiltre={(s) => posaFiltre(c.clau, s)}
            ancora={menu.rect} onTanca={() => setMenu(null)}
          />
        )
      })() : null}

      {imp ? <MotorImpressio dades={imp} grafics={imprimible?.grafics} onTanca={() => setImp(null)} /> : null}

      {filtresMobil ? (
        <Modal obert titol={ca.taula.filtres} onTanca={() => setFiltresMobil(false)}>
          <div className="grid gap-2">
            {filtrables.map((c) => (
              <details key={c.clau} className="rounded-xl border border-vora p-2">
                <summary className="min-h-9 cursor-pointer text-[14px] font-semibold">{c.titol}{filtres[c.clau] ? ' ●' : ''}</summary>
                <div className="pt-2"><FiltreValors valors={valorsDe[c.clau] ?? []} triats={filtres[c.clau]} onCanvi={(s) => posaFiltre(c.clau, s)} /></div>
              </details>
            ))}
            <Button onClick={() => setFiltresMobil(false)}>{ca.taula.fet}</Button>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
