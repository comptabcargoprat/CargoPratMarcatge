import { useCallback, useEffect, useMemo, useState } from 'react'
import { ca } from '../i18n/ca'
import { momentMadrid, sumaDies } from '../lib/dates'
import { supabase } from '../lib/supabase'
import { Badge, Button, CampData, DataTable, Empty, ErrorState, Field, Modal, Select, Spinner, Tabs } from '../ui'
import type { To } from '../ui/Badge'
import { missatge } from './calTipus'
import { useEstat } from './estat'

type Reg = { id: number; quan: string; usuari_email: string | null; accio: string; taula: string; fila_id: string | null; abans: Record<string, unknown> | null; despres: Record<string, unknown> | null }
type Ev = { id: number; alumne_id: string; event: 'vinculat' | 'substituit' | 'desvinculat'; quan: string; per_formador: string | null; detall: string | null }

const t = ca.auditoriaPantalla
const PAGINA = 50
const TOTES = ''
const dataHora = (iso: string) =>
  new Intl.DateTimeFormat('ca-ES', { timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'medium' }).format(new Date(iso))
const valor = (v: unknown) => (v === null || v === undefined || v === '' ? t.buit : typeof v === 'object' ? JSON.stringify(v) : String(v))
const toAccio = (a: string): To => (a === 'DELETE' ? 'er' : a === 'INSERT' ? 'ok' : a.startsWith('PIN') || a === 'INFORME_PIN' ? 'pe' : 'in')

/** Interval de dies (hora de Madrid) → límits ISO per filtrar una columna timestamptz. */
function limits(des: string, fins: string) {
  return { des: des ? momentMadrid(des, '00:00') : null, finsExcl: fins ? momentMadrid(sumaDies(fins, 1), '00:00') : null }
}

function Paginador({ pagina, total, onCanvi }: { pagina: number; total: number; onCanvi: (p: number) => void }) {
  const n = Math.max(1, Math.ceil(total / PAGINA))
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-[13px] text-text2">{t.total(total)} · {t.pagina(pagina + 1, n)}</span>
      <div className="flex gap-2">
        <Button mida="petit" variant="secundari" disabled={pagina === 0} onClick={() => onCanvi(pagina - 1)}>{t.anterior}</Button>
        <Button mida="petit" variant="secundari" disabled={pagina + 1 >= n} onClick={() => onCanvi(pagina + 1)}>{t.seguent}</Button>
      </div>
    </div>
  )
}

/** Detall d'un registre: camps que han canviat (UPDATE) o tots els camps (alta/esborrat). */
function Detall({ r }: { r: Reg }) {
  if (!r.abans && !r.despres) return <p className="text-text2">{t.senseDetall}</p>
  const claus = Array.from(new Set([...Object.keys(r.abans ?? {}), ...Object.keys(r.despres ?? {})]))
  const canvi = r.abans && r.despres
  const files = claus.filter((k) => !canvi || JSON.stringify(r.abans?.[k]) !== JSON.stringify(r.despres?.[k]))
  return (
    <div className="grid gap-2">
      {canvi ? <p className="text-[13px] text-text2">{t.nomesCanviats}</p> : null}
      {files.length === 0 ? <p className="text-text2">{t.senseCanvis}</p> : (
        <div className="overflow-x-auto rounded-xl border border-vora">
          <table className="w-full border-collapse text-[13px]">
            <thead><tr className="border-b border-vora bg-elevat text-left"><th className="px-3 py-2">{t.camp}</th>{r.abans ? <th className="px-3 py-2">{t.abans}</th> : null}{r.despres ? <th className="px-3 py-2">{t.despres}</th> : null}</tr></thead>
            <tbody>
              {files.map((k) => (
                <tr key={k} className="border-b border-vora last:border-0 align-top">
                  <td className="hora px-3 py-1.5 font-semibold">{k}</td>
                  {r.abans ? <td className="hora break-all px-3 py-1.5">{valor(r.abans[k])}</td> : null}
                  {r.despres ? <td className="hora break-all px-3 py-1.5">{valor(r.despres[k])}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Registre() {
  const [taula, setTaula] = useEstat<string>('auditoria.taula', TOTES)
  const [accio, setAccio] = useEstat<string>('auditoria.accio', TOTES)
  const [usuari, setUsuari] = useEstat<string>('auditoria.usuari', '')
  const [des, setDes] = useEstat<string>('auditoria.des', '')
  const [fins, setFins] = useEstat<string>('auditoria.fins', '')
  const [pagina, setPagina] = useState(0)
  const [files, setFiles] = useState<Reg[] | null>(null)
  const [total, setTotal] = useState(0)
  const [error, setError] = useState('')
  const [obert, setObert] = useState<Reg | null>(null)
  const invertit = des !== '' && fins !== '' && des > fins

  const carrega = useCallback(async () => {
    if (invertit) return
    try {
      const { des: d, finsExcl } = limits(des, fins)
      let q = supabase
        .from('auditoria')
        .select('id,quan,usuari_email,accio,taula,fila_id,abans,despres', { count: 'exact' })
        .order('quan', { ascending: false })
        .order('id', { ascending: false })
        .range(pagina * PAGINA, pagina * PAGINA + PAGINA - 1)
      if (taula) q = q.eq('taula', taula)
      if (accio) q = q.eq('accio', accio)
      if (usuari.trim()) q = q.ilike('usuari_email', `%${usuari.trim().replace(/[%_,()]/g, '')}%`)
      if (d) q = q.gte('quan', d)
      if (finsExcl) q = q.lt('quan', finsExcl)
      const r = await q
      if (r.error) throw new Error(r.error.message)
      setFiles(r.data as Reg[])
      setTotal(r.count ?? 0)
      setError('')
    } catch (e) {
      setError(missatge(e, ca.comu.errorGeneric))
    }
  }, [taula, accio, usuari, des, fins, pagina, invertit])

  useEffect(() => {
    void carrega()
  }, [carrega])

  const canvia = <T,>(f: (v: T) => void) => (v: T) => {
    setPagina(0)
    f(v)
  }
  const hiHaFiltres = taula !== TOTES || accio !== TOTES || usuari !== '' || des !== '' || fins !== ''

  return (
    <div className="grid gap-4">
      <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Select etiqueta={t.filtreTaula} value={taula} onChange={(e) => canvia(setTaula)(e.target.value)}>
          <option value={TOTES}>{t.totes}</option>
          {Object.entries(t.taules).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select etiqueta={t.filtreAccio} value={accio} onChange={(e) => canvia(setAccio)(e.target.value)}>
          <option value={TOTES}>{t.totesAccions}</option>
          {Object.entries(t.accions).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Field etiqueta={t.filtreUsuari} ajuda={t.filtreUsuariAjuda} value={usuari} onChange={(e) => canvia(setUsuari)(e.target.value)} />
        <CampData etiqueta={t.des} valor={des} onCanvi={canvia(setDes)} />
        <CampData etiqueta={t.fins} valor={fins} onCanvi={canvia(setFins)} error={invertit ? ca.informes.datesInvertides : undefined} />
      </div>
      {hiHaFiltres ? <div><Button variant="fantasma" mida="petit" onClick={() => { setPagina(0); setTaula(TOTES); setAccio(TOTES); setUsuari(''); setDes(''); setFins('') }}>{t.netejaFiltres}</Button></div> : null}

      {error && !files ? <ErrorState titol={t.errorCarrega} detall={error} onReintenta={() => void carrega()} /> : null}
      {!files && !error ? <Spinner etiqueta={ca.comu.carregant} /> : null}
      {files && files.length === 0 ? <Empty titol={t.cap} text={t.capText} /> : null}
      {files && files.length > 0 ? (
        <>
          <DataTable imprimible={{ titol: ca.impressio.titols.auditoria }}
            files={files}
            id={(r) => String(r.id)}
            columnes={[
              { clau: 'quan', titol: t.colQuan, valor: (r) => dataHora(r.quan), ordre: (r) => r.quan, cel: (r) => <span className="hora text-[13px]">{dataHora(r.quan)}</span> },
              { clau: 'usuari', titol: t.colUsuari, valor: (r) => r.usuari_email, cel: (r) => <span className="break-all">{r.usuari_email ?? '—'}</span> },
              { clau: 'accio', titol: t.colAccio, valor: (r) => t.accions[r.accio] ?? r.accio, cel: (r) => <Badge to={toAccio(r.accio)}>{t.accions[r.accio] ?? r.accio}</Badge> },
              { clau: 'taula', titol: t.colTaula, valor: (r) => t.taules[r.taula] ?? r.taula, cel: (r) => t.taules[r.taula] ?? r.taula },
              { clau: 'fila', titol: t.colFila, valor: (r) => r.fila_id, cel: (r) => <span className="hora break-all text-[13px]">{r.fila_id ? (r.fila_id.length > 14 ? `${r.fila_id.slice(0, 8)}…` : r.fila_id) : '—'}</span> },
              { clau: 'detall', titol: t.colDetall, dreta: true, cel: (r) => <Button mida="petit" variant="secundari" onClick={() => setObert(r)}>{t.veuDetall}</Button> },
            ]}
          />
          <Paginador pagina={pagina} total={total} onCanvi={setPagina} />
        </>
      ) : null}

      <Modal obert={obert !== null} titol={t.detallTitol} onTanca={() => setObert(null)}>
        {obert ? (
          <div className="grid gap-3">
            <p className="flex flex-wrap items-center gap-2">
              <Badge to={toAccio(obert.accio)}>{t.accions[obert.accio] ?? obert.accio}</Badge>
              <span className="font-semibold">{t.taules[obert.taula] ?? obert.taula}</span>
              <span className="hora text-[13px] text-text2">{dataHora(obert.quan)}</span>
            </p>
            <p className="text-[13px] text-text2">{obert.usuari_email ?? '—'}{obert.fila_id ? <> · <span className="hora break-all">{obert.fila_id}</span></> : null}</p>
            <Detall r={obert} />
            <div className="flex justify-end"><Button variant="secundari" onClick={() => setObert(null)}>{ca.comu.tanca}</Button></div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

function Dispositius() {
  const [event, setEvent] = useEstat<string>('auditoria.event', TOTES)
  const [pagina, setPagina] = useState(0)
  const [files, setFiles] = useState<Ev[] | null>(null)
  const [total, setTotal] = useState(0)
  const [alumnes, setAlumnes] = useState<Record<string, string>>({})
  const [formadors, setFormadors] = useState<Record<string, string>>({})
  const [error, setError] = useState('')

  useEffect(() => {
    let viu = true
    void Promise.all([supabase.from('alumnes').select('id,nom'), supabase.from('formadors').select('id,nom')]).then(([a, f]) => {
      if (!viu) return
      setAlumnes(Object.fromEntries(((a.data ?? []) as { id: string; nom: string }[]).map((x) => [x.id, x.nom])))
      setFormadors(Object.fromEntries(((f.data ?? []) as { id: string; nom: string }[]).map((x) => [x.id, x.nom])))
    })
    return () => {
      viu = false
    }
  }, [])

  const carrega = useCallback(async () => {
    try {
      let q = supabase
        .from('dispositiu_events')
        .select('id,alumne_id,event,quan,per_formador,detall', { count: 'exact' })
        .order('quan', { ascending: false })
        .order('id', { ascending: false })
        .range(pagina * PAGINA, pagina * PAGINA + PAGINA - 1)
      if (event) q = q.eq('event', event)
      const r = await q
      if (r.error) throw new Error(r.error.message)
      setFiles(r.data as Ev[])
      setTotal(r.count ?? 0)
      setError('')
    } catch (e) {
      setError(missatge(e, ca.comu.errorGeneric))
    }
  }, [event, pagina])

  useEffect(() => {
    void carrega()
  }, [carrega])

  const tons = useMemo<Record<string, To>>(() => ({ vinculat: 'ok', substituit: 'av', desvinculat: 'er' }), [])

  return (
    <div className="grid gap-4">
      <p className="text-text2">{t.dispAjuda}</p>
      <Select etiqueta={t.dispEvent} value={event} onChange={(e) => { setPagina(0); setEvent(e.target.value) }} className="w-full sm:w-72">
        <option value={TOTES}>{t.dispTots}</option>
        {Object.entries(ca.fitxa.events).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </Select>
      {error && !files ? <ErrorState titol={t.errorCarrega} detall={error} onReintenta={() => void carrega()} /> : null}
      {!files && !error ? <Spinner etiqueta={ca.comu.carregant} /> : null}
      {files && files.length === 0 ? <Empty titol={ca.fitxa.capEvent} /> : null}
      {files && files.length > 0 ? (
        <>
          <DataTable imprimible={{ titol: ca.impressio.titols.auditoriaDispositius }}
            files={files}
            id={(e) => String(e.id)}
            columnes={[
              { clau: 'quan', titol: t.colQuan, cel: (e) => <span className="hora text-[13px]">{dataHora(e.quan)}</span> },
              { clau: 'alumne', titol: t.colAlumne, cel: (e) => <span className="font-semibold">{alumnes[e.alumne_id] ?? '—'}</span> },
              { clau: 'event', titol: t.dispEvent, cel: (e) => <Badge to={tons[e.event] ?? 'ne'}>{ca.fitxa.events[e.event] ?? e.event}</Badge> },
              { clau: 'per', titol: t.colPer, cel: (e) => (e.per_formador ? formadors[e.per_formador] ?? '—' : t.perAlumne) },
              { clau: 'detall', titol: t.colMotiu, cel: (e) => <span className="text-text2">{e.detall || '—'}</span> },
            ]}
          />
          <Paginador pagina={pagina} total={total} onCanvi={setPagina} />
        </>
      ) : null}
    </div>
  )
}

/** F11 · Auditoria (admin): registre cronològic filtrable amb abans/després, i historial de dispositius. */
export default function Auditoria() {
  const [pestanya, setPestanya] = useEstat<string>('auditoria.pestanya', 'registre')
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-bold">{t.titol}</h1>
      <p className="text-text2">{t.ajuda}</p>
      <div>
        <Tabs pestanyes={[{ id: 'registre', etiqueta: t.pRegistre }, { id: 'dispositius', etiqueta: t.pDispositius }]} actiu={pestanya} onCanvi={setPestanya} />
      </div>
      {pestanya === 'dispositius' ? <Dispositius /> : <Registre />}
    </div>
  )
}
