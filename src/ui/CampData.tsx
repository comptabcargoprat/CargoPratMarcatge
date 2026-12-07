import { useEffect, useId, useRef, useState } from 'react'
import { ca } from '../i18n/ca'
import { diesDelMes, parteData } from '../lib/dates'
import { Button } from './Button'
import { Icona } from './Icona'
import { Select } from './Select'

const p2 = (n: number) => String(n).padStart(2, '0')

type PropsData = { etiqueta: string; valor: string; onCanvi: (v: string) => void; anyMin?: number; anyMax?: number; error?: string; ajuda?: string }

/** «05122026» → «05/12/2026»: l'usuari escriu només xifres i els separadors es posen sols. */
const formata = (d: string) => (d.length <= 2 ? d : d.length <= 4 ? `${d.slice(0, 2)}/${d.slice(2)}` : `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`)
const textDeIso = (v: string) => {
  if (!v) return ''
  const p = parteData(v)
  return `${p2(p.d)}/${p2(p.m)}/${p.a}`
}
function isoDeText(t: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t)
  if (!m) return null
  const d = Number(m[1])
  const mes = Number(m[2])
  const a = Number(m[3])
  if (mes < 1 || mes > 12 || a < 1900 || d < 1 || d > diesDelMes(a, mes)) return null
  return `${a}-${p2(mes)}-${p2(d)}`
}

/** Botó de calendari: obre el selector de data del navegador (a mòbil, el natiu del sistema). */
export function BotoCalendari({ valor, onTria, min, max, etiqueta, mida = 'normal', className = '' }: {
  valor: string; onTria: (iso: string) => void; min?: string; max?: string; etiqueta: string; mida?: 'normal' | 'petit'; className?: string
}) {
  const ref = useRef<HTMLInputElement>(null)
  // Si el navegador no té showPicker (iOS antics), el camp invisible cobreix el botó i rep el toc directament
  const ambPicker = typeof HTMLInputElement !== 'undefined' && 'showPicker' in HTMLInputElement.prototype
  const obre = () => {
    try { ref.current?.showPicker() } catch { ref.current?.focus() }
  }
  return (
    <span className={`relative inline-flex ${className}`}>
      <Button type="button" variant="secundari" mida={mida} aria-label={etiqueta} title={etiqueta} onClick={obre}><Icona nom="calendari" className="h-[18px] w-[18px]" /></Button>
      <input
        ref={ref} type="date" value={valor} min={min} max={max} tabIndex={-1} aria-hidden="true"
        onChange={(e) => { if (e.target.value) onTria(e.target.value) }}
        className={`absolute inset-0 h-full w-full opacity-0 ${ambPicker ? 'pointer-events-none' : 'cursor-pointer'}`}
        style={{ colorScheme: 'light dark' }}
      />
    </span>
  )
}

/** Data en un sol camp «dd/mm/aaaa» (es pot escriure seguit, sense barres) amb botó de calendari. Valor «AAAA-MM-DD» o ''. */
export function CampData({ etiqueta, valor, onCanvi, anyMin, anyMax, error, ajuda }: PropsData) {
  const id = useId()
  const [text, setText] = useState(textDeIso(valor))
  const ultim = useRef(valor)
  useEffect(() => {
    if (valor !== ultim.current) {
      ultim.current = valor
      setText(textDeIso(valor))
    }
  }, [valor])

  const dins = (iso: string) => {
    const a = parteData(iso).a
    return (anyMin === undefined || a >= anyMin) && (anyMax === undefined || a <= anyMax)
  }
  const canvia = (brut: string) => {
    const t = formata(brut.replace(/\D/g, '').slice(0, 8))
    setText(t)
    const iso = isoDeText(t)
    const sortida = iso && dins(iso) ? iso : ''
    ultim.current = sortida
    onCanvi(sortida)
  }
  const iso = isoDeText(text)
  const invalida = text.length === 10 && (!iso || !dins(iso))
  const msg = error ?? (invalida ? ca.comu.dataInvalida : '')

  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-[15px] font-semibold">{etiqueta}</label>
      <div className="flex items-center gap-2">
        <input
          id={id} type="text" inputMode="numeric" autoComplete="off" maxLength={10} placeholder={ca.comu.dataFormat} value={text}
          aria-invalid={msg ? true : undefined} onChange={(e) => canvia(e.target.value)}
          className="min-h-11 w-full min-w-0 rounded-xl border border-vora bg-fons px-3 text-[16px] text-text hora"
        />
        <BotoCalendari
          valor={iso ?? ''} etiqueta={`${etiqueta}: ${ca.comu.obreCalendari}`}
          min={anyMin ? `${anyMin}-01-01` : undefined} max={anyMax ? `${anyMax}-12-31` : undefined}
          onTria={(v) => { ultim.current = v; setText(textDeIso(v)); onCanvi(v) }}
        />
      </div>
      {msg ? <p className="mt-1 text-[13px] font-semibold text-er-fg">{msg}</p> : ajuda ? <p className="mt-1 text-[13px] text-text2">{ajuda}</p> : null}
    </div>
  )
}

type PropsHora = { etiqueta: string; valor: string; onCanvi: (v: string) => void; error?: string; ajuda?: string }

/** Hora amb dos desplegables (hores i minuts de 5 en 5). Valor «HH:MM» o ''. */
export function CampHora({ etiqueta, valor, onCanvi, error, ajuda }: PropsHora) {
  const [h, mi] = valor ? valor.slice(0, 5).split(':') : ['', '']
  const minuts = Array.from({ length: 12 }, (_, i) => p2(i * 5))
  if (mi && !minuts.includes(mi)) minuts.push(mi)
  minuts.sort()
  const emet = (nh: string, nm: string) => onCanvi(nh ? `${nh}:${nm || '00'}` : '')
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-[15px] font-semibold">{etiqueta}</legend>
      <div className="grid grid-cols-2 gap-2">
        <Select aria-label={`${etiqueta}: ${ca.comu.hores}`} value={h} onChange={(e) => emet(e.target.value, mi)}>
          <option value="">{ca.comu.hora}</option>
          {Array.from({ length: 24 }, (_, i) => <option key={i} value={p2(i)}>{p2(i)}</option>)}
        </Select>
        <Select aria-label={`${etiqueta}: ${ca.comu.minuts}`} value={mi} onChange={(e) => emet(h || '08', e.target.value)}>
          <option value="">{ca.comu.min}</option>
          {minuts.map((x) => <option key={x} value={x}>{x}</option>)}
        </Select>
      </div>
      {error ? <p className="mt-1 text-[13px] font-semibold text-er-fg">{error}</p> : ajuda ? <p className="mt-1 text-[13px] text-text2">{ajuda}</p> : null}
    </fieldset>
  )
}
