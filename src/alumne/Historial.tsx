import { useCallback, useEffect, useRef, useState } from 'react'
import { ca } from '../i18n/ca'
import { rpcAlumne } from '../lib/api'
import { data as formataData, durada, saldo } from '../lib/format'
import { Badge, Card, Empty, ErrorState, Glif, Spinner, Stat, Tabs } from '../ui'
import { Button } from '../ui'
import Enrere from './Enrere'
import type { To } from '../ui/Badge'
import { CODIS_PERDUT, type CtxSessio, type Estat } from './tipus'

type Tot = {
  dies_lectius: number; dies_assistits: number; faltes: number; faltes_avisades: number; faltes_sense_avis: number
  dies_sense_sortida: number; minuts_esperats: number; minuts_ordinaris: number; saldo_minuts: number
  minuts_ampliats: number; pct_assistencia: number
}
type Dia = {
  dia: string; lectiu: boolean; tipus: string; motiu: string; hora_inici: string | null; hora_fi: string | null
  minuts_esperats: number; tancat: boolean; assistit: boolean; sense_sortida: boolean; en_curs: boolean
  minuts_ordinaris: number; minuts_ampliats: number; saldo_minuts: number | null; avisos: number
  marques: { id: number; tipus: 'ENTRADA' | 'SORTIDA'; hora: string }[]
}

function estatDia(d: Dia): { to: To; text: string } {
  if (!d.lectiu) {
    return d.tipus === 'festiu' ? { to: 'er', text: ca.alumne.estFestiu(d.motiu) } : { to: 'ne', text: ca.alumne.estNoLectiu(d.motiu) }
  }
  if (d.sense_sortida) return { to: 'pe', text: ca.alumne.estSenseSortida }
  if (d.en_curs) return { to: 'in', text: ca.alumne.estEnCurs }
  if (d.tancat && d.assistit) return { to: 'ok', text: ca.alumne.estAssistit }
  if (d.tancat) return d.avisos > 0 ? { to: 'av', text: ca.alumne.estFaltaAvisada } : { to: 'er', text: ca.alumne.estFalta }
  return { to: 'ne', text: ca.alumne.estLectiu }
}

/** S4 Historial i posició. */
export default function Historial({ ctx, estat, onEnrere }: { ctx: CtxSessio; estat: Estat; onEnrere: () => void }) {
  const [pestanya, setPestanya] = useState<'mes' | 'curs'>('mes')
  const [off, setOff] = useState(0) // mesos respecte al mes actual (≤ 0)
  const [resum, setResum] = useState<{ curs: Tot; mes: Tot } | null>(null)
  const [dies, setDies] = useState<Dia[] | null>(null)
  const [err, setErr] = useState('')
  const ctxRef = useRef(ctx)
  ctxRef.current = ctx

  const [y, m] = estat.avui.dia.split('-').map(Number)
  const des = new Date(Date.UTC(y, m - 1 + off, 1)).toISOString().slice(0, 10)
  const fins = new Date(Date.UTC(y, m + off, 0)).toISOString().slice(0, 10)
  const titolMes = new Intl.DateTimeFormat('ca-ES', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(des))

  const carrega = useCallback(async () => {
    const ctx = ctxRef.current
    setErr('')
    setDies(null)
    const [r1, r2] = await Promise.all([
      rpcAlumne<{ curs: Tot; mes: Tot }>('alumne_resum', { p_auth: ctx.auth }),
      rpcAlumne<{ dies: Dia[] }>('alumne_historial', { p_auth: ctx.auth, p_des: des, p_fins: fins }),
    ])
    for (const r of [r1, r2]) {
      if (!r.ok) {
        if (CODIS_PERDUT.includes(r.codi)) return ctx.onPerdut(r.codi, r.missatge)
        return setErr(r.missatge)
      }
    }
    if (r1.ok) setResum({ curs: r1.curs, mes: r1.mes })
    if (r2.ok) setDies(r2.dies)
  }, [des, fins])

  useEffect(() => { void carrega() }, [carrega])

  const t = resum ? resum[pestanya] : null

  return (
    <>
      <Enrere onClick={onEnrere} />
      <h1 className="text-2xl font-bold">{ca.alumne.historialTitol}</h1>
      <Tabs pestanyes={[{ id: 'mes', etiqueta: ca.alumne.mes }, { id: 'curs', etiqueta: ca.alumne.curs }]} actiu={pestanya} onCanvi={(id) => setPestanya(id as 'mes' | 'curs')} />

      {err && <ErrorState titol={err} onReintenta={carrega} />}
      {!err && !t && <Spinner />}

      {t && (
        <Card className="grid grid-cols-2 gap-4">
          <Stat etiqueta={ca.alumne.assistencia} valor={`${t.pct_assistencia}%`} />
          <Stat etiqueta={ca.alumne.horesFetes} valor={durada(t.minuts_ordinaris)} nota={`${ca.alumne.horesEsperades}: ${durada(t.minuts_esperats)}`} />
          <Stat
            etiqueta={ca.alumne.saldo}
            valor={<span className={t.saldo_minuts < 0 ? 'text-er-fg' : t.saldo_minuts > 0 ? 'text-ok-fg' : ''}>{saldo(t.saldo_minuts)}</span>}
          />
          <Stat etiqueta={ca.alumne.faltes} valor={t.faltes} nota={t.faltes ? ca.alumne.faltesAvisades(t.faltes_avisades) : undefined} />
          <div className="col-span-2 rounded-xl border border-in-vora bg-in-bg p-3 text-in-fg">
            <p className="text-[13px] font-semibold">{ca.alumne.ampliades} · {ca.alumne.ampliadesNota}</p>
            <p className="hora text-xl">{durada(t.minuts_ampliats)}</p>
          </div>
          {t.dies_sense_sortida > 0 && (
            <div className="col-span-2"><Badge to="pe">{ca.alumne.senseSortidaAvis(t.dies_sense_sortida)}</Badge></div>
          )}
        </Card>
      )}

      <div className="flex items-center justify-between gap-2">
        <Button variant="secundari" aria-label={ca.alumne.mesAnterior} onClick={() => setOff(off - 1)}><Glif nom="esquerra" glif="‹" /></Button>
        <h2 className="font-bold capitalize">{titolMes}</h2>
        <Button variant="secundari" aria-label={ca.alumne.mesSeguent} disabled={off >= 0} onClick={() => setOff(off + 1)}><Glif nom="dreta" glif="›" /></Button>
      </div>

      {dies && dies.length === 0 && <Empty titol={ca.alumne.capDia} />}
      {dies?.map((d) => {
        const e = estatDia(d)
        return (
          <Card key={d.dia} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold capitalize">{formataData(d.dia)}</p>
              <Badge to={e.to}>{e.text}</Badge>
            </div>
            {d.marques.length > 0 && (
              <ul className="flex flex-wrap gap-x-4 gap-y-1">
                {d.marques.map((mk) => (
                  <li key={mk.id} className="text-[15px]">
                    <span className="text-text2">{mk.tipus === 'ENTRADA' ? ca.alumne.entrada : ca.alumne.sortida}</span>{' '}
                    <span className="hora">{mk.hora}</span>
                  </li>
                ))}
              </ul>
            )}
            {d.lectiu && d.tancat && (d.minuts_ordinaris > 0 || d.minuts_ampliats > 0) && (
              <p className="text-[13px] text-text2">
                {ca.alumne.ordinaries}: <span className="hora">{durada(d.minuts_ordinaris)}</span>
                {d.minuts_ampliats > 0 && <> · {ca.alumne.ampliades}: <span className="hora">{durada(d.minuts_ampliats)}</span></>}
                {d.saldo_minuts !== null && <> · {ca.alumne.saldo}: <span className="hora">{saldo(d.saldo_minuts)}</span></>}
              </p>
            )}
          </Card>
        )
      })}
    </>
  )
}
