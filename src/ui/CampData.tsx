import { ca } from '../i18n/ca'
import { useEffect, useState } from 'react'
import { diesDelMes, MESOS, parteData } from '../lib/dates'
import { Select } from './Select'

const p2 = (n: number) => String(n).padStart(2, '0')
const SEL = 'camp-select min-h-11 w-full min-w-0 rounded-xl border border-vora bg-fons px-3 text-[16px] text-text'

type PropsData = { etiqueta: string; valor: string; onCanvi: (v: string) => void; anyMin?: number; anyMax?: number; error?: string; ajuda?: string }

/** Data amb tres desplegables (dia, mes, any): a mòbil és més fiable que <input type="date"> (DEC-68). Valor «AAAA-MM-DD» o ''. */
export function CampData({ etiqueta, valor, onCanvi, anyMin, anyMax, error, ajuda }: PropsData) {
  const ini = valor ? parteData(valor) : { a: 0, m: 0, d: 0 }
  const [a, setA] = useState(ini.a)
  const [m, setM] = useState(ini.m)
  const [d, setD] = useState(ini.d)
  useEffect(() => {
    if (valor) {
      const p = parteData(valor)
      setA(p.a)
      setM(p.m)
      setD(p.d)
    }
  }, [valor])

  const any0 = new Date().getFullYear()
  const mn = Math.min(anyMin ?? any0 - 1, a || any0)
  const mx = Math.max(anyMax ?? any0 + 3, a || any0)
  const anys = Array.from({ length: mx - mn + 1 }, (_, i) => mn + i)

  const emet = (na: number, nm: number, nd: number) => {
    setA(na)
    setM(nm)
    setD(nd)
    if (na && nm && nd) onCanvi(`${na}-${p2(nm)}-${p2(nd)}`)
    else onCanvi('')
  }
  const canviaA = (v: number) => emet(v, m, d && m && v ? Math.min(d, diesDelMes(v, m)) : d)
  const canviaM = (v: number) => emet(a, v, d && a && v ? Math.min(d, diesDelMes(a, v)) : d)
  const maxDia = a && m ? diesDelMes(a, m) : 31

  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-[15px] font-semibold">{etiqueta}</legend>
      <div className="grid grid-cols-[4.5rem_1fr_5.5rem] gap-2">
        <select aria-label={`${etiqueta}: ${ca.comu.dia.toLowerCase()}`} className={SEL} value={d || ''} onChange={(e) => emet(a, m, Number(e.target.value))}>
          <option value="">{ca.comu.dia}</option>
          {Array.from({ length: maxDia }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select>
        <select aria-label={`${etiqueta}: ${ca.comu.mes.toLowerCase()}`} className={SEL} value={m || ''} onChange={(e) => canviaM(Number(e.target.value))}>
          <option value="">{ca.comu.mes}</option>
          {MESOS.map((x, i) => <option key={i} value={i + 1}>{x}</option>)}
        </select>
        <select aria-label={`${etiqueta}: ${ca.comu.any.toLowerCase()}`} className={SEL} value={a || ''} onChange={(e) => canviaA(Number(e.target.value))}>
          <option value="">{ca.comu.any}</option>
          {anys.map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
      </div>
      {error ? <p className="mt-1 text-[13px] font-semibold text-er-fg">{error}</p> : ajuda ? <p className="mt-1 text-[13px] text-text2">{ajuda}</p> : null}
    </fieldset>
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
