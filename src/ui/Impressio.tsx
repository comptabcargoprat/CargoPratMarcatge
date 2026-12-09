import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ca } from '../i18n/ca'
import { avuiIso, dataCurta } from '../lib/dates'
import { imprimeixZona, type Orientacio } from '../lib/imprimeix'
import { Button } from './Button'
import { Field } from './Field'
import { Icona } from './Icona'
import { Modal } from './Modal'

export type ColImp = { clau: string; titol: string; dreta?: boolean }
/** Les cel·les ja són text: el motor no sap res de les dades, només les maqueta. */
export type DadesImp = { titol: string; subtitol?: string; columnes: ColImp[]; files: string[][]; confidencial?: boolean }

type Lletra = 'p' | 'n' | 'g'
type Ajust = 'auto' | 'pagina'
const t = ca.impressio
const PAPER = { vertical: { w: 794, h: 1123 }, horitzontal: { w: 1123, h: 794 } } as const
const MARGE = 38 // 1 cm a 96 dpi

const horaAra = () =>
  new Intl.DateTimeFormat('ca-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date())

function TaulaImp({ cols, files, lletra, ajust, numera }: { cols: ColImp[]; files: string[][]; lletra: Lletra; ajust: Ajust; numera: boolean }) {
  return (
    <table className={`imp-taula imp-lletra-${lletra} ${ajust === 'pagina' ? 'imp-fixa' : ''}`}>
      <thead>
        <tr>
          {numera ? <th className="imp-num">{t.num}</th> : null}
          {cols.map((c) => <th key={c.clau} className={c.dreta ? 'imp-dreta' : ''}>{c.titol}</th>)}
        </tr>
      </thead>
      <tbody>
        {files.map((f, i) => (
          <tr key={i}>
            {numera ? <td className="imp-num">{i + 1}</td> : null}
            {f.map((v, j) => <td key={cols[j].clau} className={cols[j].dreta ? 'imp-dreta' : ''}>{v}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Capcalera({ titol, subtitol }: { titol: string; subtitol: string }) {
  return (
    <header className="imp-cap">
      <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" className="imp-logo" onError={(e) => { e.currentTarget.style.display = 'none' }} />
      <h1>{titol}</h1>
      {subtitol ? <p>{subtitol}</p> : null}
      <p className="imp-gen">{t.generat(dataCurta(avuiIso()), horaAra())}</p>
    </header>
  )
}

/** Finestra d'impressió: opcions de pàgina (orientació, lletra, ajust, columnes i ordre) i vista prèvia de la primera pàgina. */
export function MotorImpressio({ dades, grafics, onTanca }: { dades: DadesImp; /** Gràfics ja dibuixats (opcional): s'imprimeixen abans de la taula. */ grafics?: ReactNode; onTanca: () => void }) {
  const [titol, setTitol] = useState(dades.titol)
  const [subtitol, setSubtitol] = useState(dades.subtitol ?? '')
  const [orientacio, setOrientacio] = useState<Orientacio>(dades.columnes.length > 7 ? 'horitzontal' : 'vertical')
  const [lletra, setLletra] = useState<Lletra>(dades.columnes.length > 10 ? 'p' : 'n')
  const [ajust, setAjust] = useState<Ajust>(dades.columnes.length > 7 ? 'pagina' : 'auto')
  const [numera, setNumera] = useState(false)
  const [ambGrafics, setAmbGrafics] = useState(true)
  const [ordre, setOrdre] = useState<string[]>(() => dades.columnes.map((c) => c.clau))
  const [triades, setTriades] = useState<Set<string>>(() => new Set(dades.columnes.map((c) => c.clau)))

  const perClau = useMemo(() => new Map(dades.columnes.map((c, i) => [c.clau, { c, i }])), [dades.columnes])
  const actives = ordre.filter((k) => triades.has(k))
  const cols = actives.map((k) => perClau.get(k)!.c)
  const files = useMemo(() => dades.files.map((f) => actives.map((k) => f[perClau.get(k)!.i])), [dades.files, actives, perClau])

  const mou = (k: string, d: -1 | 1) => {
    const i = ordre.indexOf(k)
    const j = i + d
    if (j < 0 || j >= ordre.length) return
    const n = [...ordre]
    ;[n[i], n[j]] = [n[j], n[i]]
    setOrdre(n)
  }
  const alterna = (k: string) => {
    const n = new Set(triades)
    if (n.has(k)) n.delete(k)
    else n.add(k)
    setTriades(n)
  }

  // Vista prèvia: full A4 a escala 1:1 reduït per CSS fins a l'amplada disponible
  const paper = PAPER[orientacio]
  const caixa = useRef<HTMLDivElement>(null)
  const [escala, setEscala] = useState(0.5)
  useEffect(() => {
    const el = caixa.current
    if (!el) return
    const calcula = () => setEscala(Math.min(1, el.clientWidth / paper.w))
    calcula()
    const ro = new ResizeObserver(calcula)
    ro.observe(el)
    return () => ro.disconnect()
  }, [paper.w])

  const conf = !!dades.confidencial
  const imprimeix = () => imprimeixZona({ orientacio })

  const contingut = (
    <>
      {conf ? <div className="imp-marca">{t.confidencial}</div> : null}
      <Capcalera titol={titol} subtitol={subtitol} />
      {grafics && ambGrafics ? grafics : null}
      <TaulaImp cols={cols} files={files} lletra={lletra} ajust={ajust} numera={numera} />
      <p className="imp-peu">{t.nFiles(files.length)}{conf ? ` · ${t.confidencialText}` : ''}</p>
    </>
  )

  const opcio = 'grid gap-1'
  return (
    <>
      <Modal obert titol={t.titolFinestra} onTanca={onTanca} ample>
        <div className="grid gap-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
          <div className="grid content-start gap-3">
            <Field etiqueta={t.titol} value={titol} onChange={(e) => setTitol(e.target.value)} maxLength={120} />
            <Field etiqueta={t.subtitol} value={subtitol} onChange={(e) => setSubtitol(e.target.value)} maxLength={300} />
            <div className="grid grid-cols-2 gap-3">
              <label className={opcio}>
                <span className="text-[15px] font-semibold">{t.orientacio}</span>
                <select className="camp-select min-h-11 rounded-xl border border-vora bg-fons px-3 text-[16px]" value={orientacio} onChange={(e) => setOrientacio(e.target.value as Orientacio)}>
                  <option value="vertical">{t.vertical}</option>
                  <option value="horitzontal">{t.horitzontal}</option>
                </select>
              </label>
              <label className={opcio}>
                <span className="text-[15px] font-semibold">{t.lletra}</span>
                <select className="camp-select min-h-11 rounded-xl border border-vora bg-fons px-3 text-[16px]" value={lletra} onChange={(e) => setLletra(e.target.value as Lletra)}>
                  <option value="p">{t.petita}</option>
                  <option value="n">{t.normal}</option>
                  <option value="g">{t.gran}</option>
                </select>
              </label>
            </div>
            <label className={opcio}>
              <span className="text-[15px] font-semibold">{t.ajust}</span>
              <select className="camp-select min-h-11 rounded-xl border border-vora bg-fons px-3 text-[16px]" value={ajust} onChange={(e) => setAjust(e.target.value as Ajust)}>
                <option value="auto">{t.ajustAuto}</option>
                <option value="pagina">{t.ajustPagina}</option>
              </select>
            </label>
            <label className="inline-flex min-h-10 items-center gap-2 text-[15px]">
              <input type="checkbox" className="size-5" checked={numera} onChange={(e) => setNumera(e.target.checked)} />
              {t.numera}
            </label>
            {grafics ? (
              <label className="inline-flex min-h-10 items-center gap-2 text-[15px]">
                <input type="checkbox" className="size-5" checked={ambGrafics} onChange={(e) => setAmbGrafics(e.target.checked)} />
                {t.inclouGrafics}
              </label>
            ) : null}
            <fieldset className="grid gap-1">
              <legend className="mb-1 text-[15px] font-semibold">{t.columnes}</legend>
              <ul className="max-h-60 overflow-y-auto rounded-xl border border-vora p-1">
                {ordre.map((k, i) => {
                  const c = perClau.get(k)!.c
                  return (
                    <li key={k} className="flex items-center gap-1 rounded-lg px-1 hover:bg-elevat">
                      <label className="flex min-h-9 min-w-0 flex-1 cursor-pointer items-center gap-2 text-[14px]">
                        <input type="checkbox" className="size-4" checked={triades.has(k)} onChange={() => alterna(k)} />
                        <span className="truncate">{c.titol}</span>
                      </label>
                      <button type="button" aria-label={`${t.amunt}: ${c.titol}`} disabled={i === 0} onClick={() => mou(k, -1)} className="grid size-8 place-items-center rounded-lg text-text2 hover:bg-fons disabled:opacity-30"><Icona nom="amunt" /></button>
                      <button type="button" aria-label={`${t.avall}: ${c.titol}`} disabled={i === ordre.length - 1} onClick={() => mou(k, 1)} className="grid size-8 place-items-center rounded-lg text-text2 hover:bg-fons disabled:opacity-30"><Icona nom="baixa" /></button>
                    </li>
                  )
                })}
              </ul>
              {cols.length === 0 ? <p className="text-[13px] font-semibold text-er-fg">{t.capColumna}</p> : null}
            </fieldset>
          </div>

          <div className="min-w-0">
            <p className="mb-2 text-[13px] text-text2">{t.previa} · {t.nFiles(files.length)}</p>
            <div ref={caixa} className="overflow-hidden rounded-xl border border-vora bg-elevat" style={{ height: paper.h * escala }}>
              <div className="imp-full" style={{ width: paper.w, minHeight: paper.h, padding: MARGE, transform: `scale(${escala})`, transformOrigin: 'top left' }}>
                {contingut}
              </div>
            </div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button variant="secundari" onClick={onTanca}>{t.tanca}</Button>
          <Button disabled={cols.length === 0 || files.length === 0} onClick={imprimeix}><Icona nom="imprimeix" className="mr-2 h-4 w-4" />{t.imprimeix}</Button>
        </div>
      </Modal>
      {/* Zona que realment s'imprimeix: viu a <body> perquè cap contenidor la talli */}
      {createPortal(<div className="zona-impressio imp" aria-hidden="true">{contingut}</div>, document.body)}
    </>
  )
}
