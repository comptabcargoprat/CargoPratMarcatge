import { useEffect, useState } from 'react'
import { ca } from '../i18n/ca'
import { rpcFormador } from '../lib/api'
import { avuiIso, dowIso, hhmm, iso, nomMes } from '../lib/dates'
import { useMemo, type CSSProperties } from 'react'
import { Button, ErrorState, Icona, Spinner } from '../ui'
import { EtiquetaColor } from '../ui/EtiquetaColor'
import { presentacio, type DiaMes, type Excepcio, type Festiu, type Periode } from './calTipus'
import { CATEGORIES, HEX, type Categoria, type Color } from './paleta'

function Horari({ d }: { d: DiaMes }) {
  return d.hora_inici ? <span className="hora text-[13px]">{hhmm(d.hora_inici)}–{hhmm(d.hora_fi)}</span> : null
}

/** Vista mensual (F7): quadrícula a escriptori, llista a mòbil. Clicar un dia n'obre el formulari. */
export function CalMes({ cursId, versio, periodes, festius, excepcions, onDia }: {
  cursId: string; versio: number; periodes: Periode[]; festius: Festiu[]; excepcions: Excepcio[]; onDia: (data: string) => void
}) {
  const t = ca.calendari
  const avui = avuiIso()
  const [a, setA] = useState(() => Number(avui.slice(0, 4)))
  const [m, setM] = useState(() => Number(avui.slice(5, 7)))
  const [dies, setDies] = useState<DiaMes[] | null>(null)
  const [error, setError] = useState('')
  const [intent, setIntent] = useState(0)

  useEffect(() => {
    let cancelat = false
    setError('')
    rpcFormador<DiaMes[]>('f_calendari_mes', { p_curs: cursId, p_any: a, p_mes: m })
      .then((r) => { if (!cancelat) setDies(r) })
      .catch((e: Error) => { if (!cancelat) setError(e.message) })
    return () => { cancelat = true }
  }, [cursId, a, m, versio, intent])

  // Mostres de la llegenda: només els colors que s'usen ara al calendari visible, per categoria i sense duplicats
  const enUs = useMemo(() => {
    const r: Partial<Record<Categoria, Color[]>> = {}
    for (const d of dies ?? []) {
      const p = presentacio(d, periodes, festius, excepcions)
      if (!p.color || !p.categoria) continue
      const l = (r[p.categoria] ??= [])
      if (!l.includes(p.color)) l.push(p.color)
    }
    return r
  }, [dies, periodes, festius, excepcions])

  const mou = (n: number) => {
    const total = a * 12 + (m - 1) + n
    setDies(null)
    setA(Math.floor(total / 12))
    setM((total % 12) + 1)
  }
  const vesAvui = () => {
    setDies(null)
    setA(Number(avui.slice(0, 4)))
    setM(Number(avui.slice(5, 7)))
  }

  const buits = dowIso(iso(a, m, 1)) - 1
  const poden = (d: DiaMes) => d.tipus !== 'cap_de_setmana' && d.tipus !== 'fora_periode' && d.tipus !== 'sense_calendari'

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button variant="secundari" aria-label={t.mesAnterior} onClick={() => mou(-1)}><Icona nom="esquerra" /></Button>
          <h2 className="min-w-44 text-center text-xl font-bold" aria-live="polite">{nomMes(a, m)}</h2>
          <Button variant="secundari" aria-label={t.mesSeguent} onClick={() => mou(1)}><Icona nom="dreta" /></Button>
        </div>
        <Button variant="fantasma" onClick={vesAvui}>{t.iAra}</Button>
      </div>

      {error ? (
        <ErrorState titol={t.errorCarrega} detall={error} onReintenta={() => setIntent(intent + 1)} />
      ) : !dies ? (
        <Spinner etiqueta={ca.comu.carregant} />
      ) : (
        <>
          {/* Escriptori: quadrícula dilluns–diumenge */}
          <div className="hidden md:block">
            <div className="grid grid-cols-7 gap-1 text-center text-[13px] font-semibold text-text2">
              {t.dies.map((n) => <div key={n} className="py-1">{n}</div>)}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: buits }, (_, i) => <div key={`b${i}`} />)}
              {dies.map((d) => {
                const n = Number(d.dia.slice(8))
                const { color, nom } = presentacio(d, periodes, festius, excepcions)
                const marcat = poden(d) && color !== null
                return (
                  <button
                    key={d.dia}
                    type="button"
                    onClick={() => onDia(d.dia)}
                    className={`min-h-24 rounded-xl border p-2 text-left ${marcat ? 'cp-dia' : 'border-vora bg-elevat text-text2'} ${d.dia === avui ? 'ring-2 ring-marca' : ''}`}
                    style={marcat && color ? ({ '--col': HEX[color] } as CSSProperties) : undefined}
                  >
                    <span className="block text-[15px] font-bold">{n}</span>
                    {marcat ? (
                      <>
                        <span className="block text-[13px] font-semibold leading-tight">{t.tipus[d.tipus]}</span>
                        <Horari d={d} />
                        {nom ? <span className="mt-0.5 line-clamp-2 block text-[13px] leading-tight">{nom}</span> : null}
                      </>
                    ) : (
                      <span className="sr-only">{t.tipus[d.tipus]}</span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Mòbil: una fila per dia */}
          <ul className="grid gap-1 md:hidden">
            {dies.map((d) => {
              const { color, nom } = presentacio(d, periodes, festius, excepcions)
              const n = Number(d.dia.slice(8))
              const dn = t.dies[dowIso(d.dia) - 1]
              return (
                <li key={d.dia}>
                  <button
                    type="button"
                    onClick={() => onDia(d.dia)}
                    className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border px-3 text-left ${poden(d) ? 'border-vora bg-targeta' : 'border-vora bg-elevat text-text2'} ${d.dia === avui ? 'ring-2 ring-marca' : ''}`}
                  >
                    <span className="min-w-0 text-[15px]">
                      <span className="font-bold">{n}</span> {dn.toLowerCase()}
                      {nom ? <span className="block truncate text-[13px] text-text2">{nom}</span> : null}
                    </span>
                    <span className="flex items-center gap-2">
                      <Horari d={d} />
                      {color ? <EtiquetaColor color={color}>{t.tipus[d.tipus]}</EtiquetaColor> : <span className="text-[13px] text-text2">{t.tipus[d.tipus]}</span>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <p className="text-[13px] text-text2">{t.clicaDia}</p>
          <div className="flex flex-wrap items-center gap-2" aria-label={t.llegenda}>
            <span className="text-[13px] font-semibold text-text2">{t.llegenda}:</span>
            {CATEGORIES.map((c) => (
              <span key={c} className="cp-llegenda-cat">
                <span className="text-[13px] font-semibold">{t.categories[c]}</span>
                {(enUs[c] ?? []).map((k) => <span key={k} className="cp-mostra-petita" style={{ '--col': HEX[k] } as CSSProperties} title={t.colors[k]} role="img" aria-label={t.colors[k]} />)}
              </span>
            ))}
            <span className="text-[13px] text-text2">{t.llegendaColors}</span>
          </div>
        </>
      )}
    </div>
  )
}
