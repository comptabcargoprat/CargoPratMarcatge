import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ca } from '../i18n/ca'
import { rpcFormador } from '../lib/api'
import { hhmm } from '../lib/dates'
import { supabase } from '../lib/supabase'
import { Button, Empty, ErrorState, Modal, Select, Spinner, Tabs, useToast } from '../ui'
import { useAuth } from './Auth'
import { CalFestius, CalExcepcions } from './CalLlistes'
import { CalMes } from './CalMes'
import { CalPeriodes } from './CalPeriodes'
import { COLS_EXCEPCIO, COLS_FESTIU, COLS_PERIODE, missatge, type Excepcio, type Festiu, type Periode } from './calTipus'
import { useEstat } from './estat'
import { useCursos } from './Cursos'
import { ModalDia, type PropostaDia } from './ModalDia'

type Dades = { periodes: Periode[]; festius: Festiu[]; excepcions: Excepcio[] }

// F7 · Calendari del curs triat (formador i admin)
export default function Calendari() {
  const { esAdmin } = useAuth()
  const { cursos, curs, cursId, carregat } = useCursos()
  const avisa = useToast()
  const t = ca.calendari
  const [pestanya, setPestanya] = useEstat('calendari.pestanya', 'mes')
  const [dades, setDades] = useState<Dades | null>(null)
  const [error, setError] = useState('')
  const [versio, setVersio] = useState(0)
  const [dia, setDia] = useState<PropostaDia | null>(null)
  const [copia, setCopia] = useState(false)
  const [origen, setOrigen] = useState('')
  const [copiant, setCopiant] = useState(false)

  const carrega = useCallback(async () => {
    if (!cursId) return
    const [p, f, x] = await Promise.all([
      supabase.from('periodes').select(COLS_PERIODE).eq('curs_id', cursId).order('data_inici'),
      supabase.from('festius').select(COLS_FESTIU).eq('curs_id', cursId).order('data'),
      supabase.from('excepcions').select(COLS_EXCEPCIO).eq('curs_id', cursId).order('data'),
    ])
    const err = p.error ?? f.error ?? x.error
    if (err) return setError(err.message)
    setError('')
    setDades({ periodes: p.data as Periode[], festius: f.data as Festiu[], excepcions: x.data as Excepcio[] })
  }, [cursId])

  useEffect(() => {
    setDades(null)
    void carrega()
  }, [carrega])

  const canvi = () => {
    void carrega()
    setVersio((v) => v + 1)
  }

  if (!carregat) return <Spinner etiqueta={ca.comu.carregant} />
  if (!curs) return <Empty titol={ca.formador.senseCursos} text={ca.formador.senseCursosText} />
  if (error) return <ErrorState titol={t.errorCarrega} detall={error} onReintenta={() => void carrega()} />
  if (!dades) return <Spinner etiqueta={ca.comu.carregant} />

  const altres = cursos.filter((c) => c.id !== curs.id)
  const copiaCalendari = async () => {
    if (!origen) return
    setCopiant(true)
    try {
      const r = await rpcFormador<{ periodes: number; festius: number; excepcions: number }>('f_calendari_copiar', { p_origen: origen, p_desti: curs.id })
      avisa('ok', t.copiaFeta(r.periodes, r.festius, r.excepcions))
      setCopia(false)
      canvi()
    } catch (e) {
      avisa('er', missatge(e, ca.comu.errorGeneric))
    }
    setCopiant(false)
  }
  const buit = dades.periodes.length === 0 && dades.festius.length === 0 && dades.excepcions.length === 0

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t.titol}</h1>
          <p className="text-text2">
            <span className="font-semibold">{curs.nom}</span> · {t.horariBase(hhmm(curs.hora_inici), hhmm(curs.hora_fi))}
          </p>
          {esAdmin ? <Link to="/formador/cursos" className="text-[15px] font-semibold text-enllac underline">{t.canviaHorari}</Link> : null}
        </div>
        <Button variant="secundari" onClick={() => { setOrigen(''); setCopia(true) }}>{t.copia}</Button>
      </div>

      {dades.periodes.length === 0 ? (
        <p role="status" className="rounded-xl border border-av-vora bg-av-bg p-3 text-av-fg">
          <span className="block font-bold">{t.senseCalendariTitol}</span>
          <span className="block">{t.senseCalendariText}</span>
        </p>
      ) : null}

      <div className="overflow-x-auto">
        <Tabs
          pestanyes={[
            { id: 'mes', etiqueta: t.pestMes },
            { id: 'periodes', etiqueta: t.pestPeriodes },
            { id: 'festius', etiqueta: t.pestFestius },
            { id: 'excepcions', etiqueta: t.pestExcepcions },
          ]}
          actiu={pestanya}
          onCanvi={setPestanya}
        />
      </div>

      {pestanya === 'mes' ? <CalMes cursId={curs.id} versio={versio} periodes={dades.periodes} festius={dades.festius} excepcions={dades.excepcions} onDia={(d) => setDia({ data: d, fixa: true })} /> : null}
      {pestanya === 'periodes' ? <CalPeriodes curs={curs} periodes={dades.periodes} onCanvi={canvi} /> : null}
      {pestanya === 'festius' ? (
        <CalFestius cursId={curs.id} festius={dades.festius} onNou={() => setDia({ data: '', fixa: false, estat: 'festiu' })} onEdita={(d) => setDia({ data: d, fixa: true })} onCanvi={canvi} />
      ) : null}
      {pestanya === 'excepcions' ? (
        <CalExcepcions cursId={curs.id} excepcions={dades.excepcions} onNou={() => setDia({ data: '', fixa: false, estat: 'horari_especial' })} onEdita={(d) => setDia({ data: d, fixa: true })} onCanvi={canvi} />
      ) : null}

      <ModalDia proposta={dia} curs={curs} cursos={cursos} festius={dades.festius} excepcions={dades.excepcions} onTanca={() => setDia(null)} onCanvi={canvi} />

      <Modal obert={copia} titol={t.copiaTitol} onTanca={() => setCopia(false)}>
        {altres.length === 0 ? (
          <p className="text-text2">{t.copiaSenseAltres}</p>
        ) : (
          <div className="grid gap-4">
            <Select etiqueta={t.copiaOrigen} value={origen} onChange={(e) => setOrigen(e.target.value)}>
              <option value="">{t.copiaTria}</option>
              {altres.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
            </Select>
            <p className={buit ? 'text-text2' : 'rounded-xl border border-er-vora bg-er-bg p-3 font-semibold text-er-fg'}>
              {buit ? t.copiaAvisBuit : t.copiaAvis(dades.periodes.length, dades.festius.length, dades.excepcions.length)}
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secundari" onClick={() => setCopia(false)}>{ca.comu.cancela}</Button>
              <Button variant={buit ? 'primari' : 'perill'} disabled={!origen} carregant={copiant} onClick={() => void copiaCalendari()}>{t.copiaSi}</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
