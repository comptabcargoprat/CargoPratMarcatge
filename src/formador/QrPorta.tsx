import { useCallback, useEffect, useState } from 'react'
import { ca } from '../i18n/ca'
import { rpcFormador } from '../lib/api'
import { supabase } from '../lib/supabase'
import { Button, Card, ErrorState, Qr, Spinner } from '../ui'
import { missatge } from './calTipus'

type Cfg = { token_porta: string; codi_dia_actiu: boolean }
const t = ca.formador.avuiPantalla
const enllacPorta = (tk: string) => `${window.location.origin}${import.meta.env.BASE_URL}#/q/${tk}`

/** QR de la porta: l'enllaç que escanegen els alumnes, el codi del dia i la projecció a pantalla completa. */
export default function QrPorta() {
  const [cfg, setCfg] = useState<Cfg | null>(null)
  const [codi, setCodi] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [projecta, setProjecta] = useState(false)

  const carrega = useCallback(async () => {
    try {
      const c = await supabase.from('config').select('token_porta,codi_dia_actiu').eq('id', 1).single()
      if (c.error) throw c.error
      const cf = c.data as Cfg
      let cd: string | null = null
      if (cf.codi_dia_actiu) {
        try { cd = await rpcFormador<string | null>('f_codi_dia') } catch { cd = null }
      }
      setCfg(cf)
      setCodi(cd)
      setError('')
    } catch (e) {
      setError(missatge(e, ca.comu.errorGeneric))
    }
  }, [])

  useEffect(() => {
    void carrega()
    const id = window.setInterval(() => void carrega(), 30_000)
    return () => window.clearInterval(id)
  }, [carrega])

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

  if (error && !cfg) return <ErrorState titol={t.errorCarrega} detall={error} onReintenta={() => void carrega()} />
  if (!cfg) return <Spinner etiqueta={ca.comu.carregant} />
  const url = enllacPorta(cfg.token_porta)

  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-bold">{t.qrTitol}</h1>
      <Card className="flex flex-wrap items-center justify-between gap-6">
        <div className="grid gap-2">
          <p className="max-w-prose text-text2">{t.qrText}</p>
          {cfg.codi_dia_actiu ? (
            <p className="mt-2">
              <span className="text-[13px] text-text2">{t.codiDia}</span>{' '}
              {codi ? <span className="hora text-2xl font-bold tracking-widest">{codi}</span> : <span className="text-text2">{t.codiNoDisponible}</span>}
            </p>
          ) : null}
          <div className="mt-2"><Button onClick={() => setProjecta(true)}>{t.projecta}</Button></div>
        </div>
        <Qr text={url} mida={200} etiqueta={ca.formador.cfgQrTitol} />
      </Card>

      {projecta ? (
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
