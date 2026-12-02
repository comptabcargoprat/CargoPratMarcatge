import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ca } from '../i18n/ca'
import { rpcFormador } from '../lib/api'
import { supabase } from '../lib/supabase'
import { Badge, Button, Card, DataTable, Empty, ErrorState, Qr, Spinner, Stat } from '../ui'
import { missatge } from './calTipus'
import { useCursos } from './Cursos'

type Fila = {
  alumne_id: string; nom: string; estat: 'dins' | 'sortit' | 'sense_marca'
  primera_entrada: string | null; darrera_marca: string | null
  a_la_xarxa: boolean | null; origen: string | null; avisos_avui: number; sense_sortida_pendents: number
}
type Cfg = { token_porta: string; codi_dia_actiu: boolean }

const t = ca.formador.avuiPantalla
const REFRESC_MS = 30_000
const enllacPorta = (tk: string) => `${window.location.origin}${import.meta.env.BASE_URL}#/q/${tk}`

export default function Avui() {
  const { curs, carregat } = useCursos()
  const cursId = curs?.id ?? ''
  const [files, setFiles] = useState<Fila[] | null>(null)
  const [cfg, setCfg] = useState<Cfg | null>(null)
  const [codi, setCodi] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [actualitzat, setActualitzat] = useState('')
  const [projecta, setProjecta] = useState(false)

  const carrega = useCallback(async () => {
    try {
      const [f, c] = await Promise.all([
        cursId ? rpcFormador<Fila[]>('f_avui', { p_curs: cursId }) : Promise.resolve([] as Fila[]),
        supabase.from('config').select('token_porta,codi_dia_actiu').eq('id', 1).single(),
      ])
      if (c.error) throw c.error
      const cf = c.data as Cfg
      // El codi només existeix si està activat; si falla, la resta de la pantalla es mostra igualment
      let cd: string | null = null
      if (cf.codi_dia_actiu) {
        try {
          cd = await rpcFormador<string | null>('f_codi_dia')
        } catch {
          cd = null
        }
      }
      setFiles(f)
      setCfg(cf)
      setCodi(cd)
      setError('')
      setActualitzat(new Date().toLocaleTimeString('ca-ES', { hour: '2-digit', minute: '2-digit' }))
    } catch (e) {
      setError(missatge(e, ca.comu.errorGeneric))
    }
  }, [cursId])

  useEffect(() => {
    if (!carregat) return
    void carrega()
    const id = window.setInterval(() => void carrega(), REFRESC_MS)
    return () => window.clearInterval(id)
  }, [carregat, carrega])

  // Pantalla completa: Esc (o sortir del mode del navegador) tanca la projecció
  useEffect(() => {
    if (!projecta) return
    const tanca = (e: KeyboardEvent) => e.key === 'Escape' && setProjecta(false)
    const fs = () => !document.fullscreenElement && setProjecta(false)
    window.addEventListener('keydown', tanca)
    document.addEventListener('fullscreenchange', fs)
    void document.documentElement.requestFullscreen?.().catch(() => undefined)
    return () => {
      window.removeEventListener('keydown', tanca)
      document.removeEventListener('fullscreenchange', fs)
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    }
  }, [projecta])

  if (!carregat || (!files && !error)) return <Spinner etiqueta={ca.comu.carregant} />
  if (error && !files) return <ErrorState titol={t.errorCarrega} detall={error} onReintenta={() => void carrega()} />
  if (!curs) return <Empty titol={t.senseCurs} text={t.senseCursText} />

  const llista = files ?? []
  const dins = llista.filter((f) => f.estat === 'dins').length
  const sortits = llista.filter((f) => f.estat === 'sortit').length
  const senseMarca = llista.filter((f) => f.estat === 'sense_marca').length
  const pendents = llista.reduce((n, f) => n + (f.sense_sortida_pendents > 0 ? 1 : 0), 0)
  const url = cfg ? enllacPorta(cfg.token_porta) : ''

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t.titol}</h1>
        <div className="flex items-center gap-3">
          {actualitzat ? <span className="text-[13px] text-text2">{t.actualitzat(actualitzat)}</span> : null}
          <Button variant="secundari" onClick={() => void carrega()}>{t.actualitza}</Button>
        </div>
      </div>
      {error ? <p role="alert" className="text-sm text-er-fg">{t.errorRefresc}</p> : null}

      {pendents > 0 ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-er-vora bg-er-bg">
          <Badge to="er">{t.senseSortidaAvis(pendents)}</Badge>
          <Link to="../sense-sortida" className="font-semibold underline">{t.senseSortidaVes}</Link>
        </Card>
      ) : null}

      <Card className="grid grid-cols-3 gap-4">
        <Stat etiqueta={t.dins} valor={dins} />
        <Stat etiqueta={t.sortits} valor={sortits} />
        <Stat etiqueta={t.senseMarca} valor={senseMarca} />
      </Card>

      {llista.length === 0 ? (
        <Empty titol={t.buit} text={t.buitText} />
      ) : (
        <DataTable
          files={llista}
          id={(f) => f.alumne_id}
          columnes={[
            { clau: 'nom', titol: t.colNom, cel: (f) => <span className="font-semibold">{f.nom}</span> },
            {
              clau: 'estat', titol: t.colEstat,
              cel: (f) => f.estat === 'dins' ? <Badge to="ok">{t.dins}</Badge> : f.estat === 'sortit' ? <Badge to="av">{t.sortit}</Badge> : <Badge to="ne">{t.senseMarca}</Badge>,
            },
            { clau: 'entrada', titol: t.colEntrada, cel: (f) => <span className="hora">{f.primera_entrada ?? '—'}</span> },
            { clau: 'darrera', titol: t.colDarrera, cel: (f) => <span className="hora">{f.darrera_marca ?? '—'}</span> },
            { clau: 'xarxa', titol: t.colXarxa, cel: (f) => f.estat === 'sense_marca' || f.a_la_xarxa === null ? '—' : f.a_la_xarxa ? t.alCentre : t.fora },
            { clau: 'avisos', titol: t.colAvisos, dreta: true, cel: (f) => f.avisos_avui > 0 ? <Badge to="pe">{f.avisos_avui}</Badge> : <span className="text-text2">0</span> },
            { clau: 'ss', titol: t.colSenseSortida, dreta: true, cel: (f) => f.sense_sortida_pendents > 0 ? <Badge to="er">{f.sense_sortida_pendents}</Badge> : <span className="text-text2">—</span> },
          ]}
        />
      )}

      {cfg ? (
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div className="grid gap-1">
            <h2 className="text-lg font-bold">{t.qrTitol}</h2>
            <p className="max-w-prose text-text2">{t.qrText}</p>
            {cfg.codi_dia_actiu ? (
              <p className="mt-2">
                <span className="text-[13px] text-text2">{t.codiDia}</span>{' '}
                {codi ? <span className="hora text-2xl font-bold tracking-widest">{codi}</span> : <span className="text-text2">{t.codiNoDisponible}</span>}
              </p>
            ) : null}
            <div className="mt-2"><Button onClick={() => setProjecta(true)}>{t.projecta}</Button></div>
          </div>
          <Qr text={url} mida={160} etiqueta={ca.formador.cfgQrTitol} />
        </Card>
      ) : null}

      {projecta && cfg ? (
        <div role="dialog" aria-modal="true" aria-label={t.qrTitol} className="fixed inset-0 z-50 grid place-items-center bg-white p-6 text-black">
          <div className="grid justify-items-center gap-6 text-center">
            <h2 className="text-3xl font-bold">{t.projectaTitol}</h2>
            <Qr text={url} mida={Math.min(560, Math.floor(Math.min(window.innerWidth, window.innerHeight) * 0.7))} etiqueta={ca.formador.cfgQrTitol} />
            {cfg.codi_dia_actiu && codi ? (
              <p><span className="block text-xl">{t.codiDia}</span><span className="hora text-6xl font-bold tracking-widest">{codi}</span></p>
            ) : null}
            <Button variant="secundari" onClick={() => setProjecta(false)}>{t.tancaProjeccio}</Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
