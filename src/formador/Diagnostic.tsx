import { useCallback, useEffect, useMemo, useState } from 'react'
import { ca } from '../i18n/ca'
import { rpcFormador } from '../lib/api'
import { Badge, Button, Card, ErrorState, Icona, Spinner, useToast } from '../ui'
import type { To } from '../ui/Badge'
import type { NomIcona } from '../ui/Icona'
import { useAuth } from './Auth'
import { missatge } from './calTipus'

/** Última migració que aquest web espera trobar a la base de dades (a actualitzar amb cada .sql nou). */
export const ESQUEMA_ESPERAT = '26.InformesC'

type Estat = 'ok' | 'av' | 'er' | 'info'
type Prova = { id: string; grup: string; titol: string; estat: Estat; detall?: string; accio?: string }
type Resposta = { generat: string; versio_esquema: string | null; proves: Prova[] }

const t = ca.diagnostic
const GRUPS = ['esquema', 'seguretat', 'cron', 'config', 'dades', 'front'] as const
const TO: Record<Estat, To> = { ok: 'ok', av: 'av', er: 'er', info: 'in' }
const ICONA: Record<Estat, NomIcona> = { ok: 'ok', av: 'alerta', er: 'tanca', info: 'info' }
const numVersio = (v: string | null) => (v ? parseInt(v.split('.')[0], 10) || 0 : 0)

const hora = (iso: string) =>
  new Intl.DateTimeFormat('ca-ES', { timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'medium' }).format(new Date(iso))

/** Semàfor del sistema: la base de dades fa les comprovacions (f_diagnostic) i el navegador hi afegeix les seves. Només lectura, només admin. */
export default function Diagnostic() {
  const { formador } = useAuth()
  const avisa = useToast()
  const [dades, setDades] = useState<(Resposta & { ms: number; deriva: number }) | null>(null)
  const [error, setError] = useState('')
  const [carrega, setCarrega] = useState(true)

  const comprova = useCallback(async () => {
    setCarrega(true)
    setError('')
    try {
      const t0 = performance.now()
      const r = await rpcFormador<Resposta>('f_diagnostic')
      const ms = Math.round(performance.now() - t0)
      setDades({ ...r, ms, deriva: Math.round((Date.parse(r.generat) - Date.now()) / 1000) })
    } catch (e) {
      setDades(null)
      const m = missatge(e, t.error)
      setError(/f_diagnostic|function/i.test(m) ? `${m} ${t.errorFalta}` : m)
    } finally {
      setCarrega(false)
    }
  }, [])
  useEffect(() => { void comprova() }, [comprova])

  const proves = useMemo<Prova[]>(() => {
    if (!dades) return []
    const f: Prova[] = []
    const bd = numVersio(dades.versio_esquema)
    const web = numVersio(ESQUEMA_ESPERAT)
    f.push(bd === web
      ? { id: 'FR01', grup: 'esquema', titol: t.frVersioTitol, estat: 'ok', detall: t.frVersioOk(dades.versio_esquema ?? '') }
      : bd < web
        ? { id: 'FR01', grup: 'esquema', titol: t.frVersioTitol, estat: 'er', detall: t.frVersioVella(dades.versio_esquema ?? '—', ESQUEMA_ESPERAT), accio: t.frVersioAccio }
        : { id: 'FR01', grup: 'esquema', titol: t.frVersioTitol, estat: 'av', detall: t.frVersioNova(dades.versio_esquema ?? '—', ESQUEMA_ESPERAT), accio: t.frVersioNovaAccio })
    f.push({ id: 'FR02', grup: 'front', titol: t.frLatTitol, estat: dades.ms > 4000 ? 'av' : 'ok', detall: t.frLatDetall(dades.ms), accio: dades.ms > 4000 ? t.frLatAccio : undefined })
    const min = Math.abs(dades.deriva) / 60
    f.push(min >= 2
      ? { id: 'FR03', grup: 'front', titol: t.frRellotgeTitol, estat: 'av', detall: t.frRellotgeAv(Math.round(min), dades.deriva < 0), accio: t.frRellotgeAccio }
      : { id: 'FR03', grup: 'front', titol: t.frRellotgeTitol, estat: 'ok', detall: t.frRellotgeOk(Math.abs(dades.deriva)) })
    f.push({ id: 'FR04', grup: 'front', titol: t.frSessioTitol, estat: 'info', detall: t.frSessioDetall(formador?.email ?? '—', formador?.rol ?? '—') })
    return [...dades.proves, ...f]
  }, [dades, formador])

  const comptes = useMemo(() => {
    const n = { ok: 0, av: 0, er: 0, info: 0 }
    proves.forEach((p) => { n[p.estat] += 1 })
    return n
  }, [proves])
  const global: 'ok' | 'av' | 'er' = comptes.er > 0 ? 'er' : comptes.av > 0 ? 'av' : 'ok'

  const copia = async () => {
    const text = [
      `Diagnòstic del sistema · ${dades ? hora(dades.generat) : ''} · esquema ${dades?.versio_esquema ?? '—'} (web espera ${ESQUEMA_ESPERAT})`,
      t.resumText(comptes.er, comptes.av, comptes.ok, comptes.info),
      ...proves.map((p) => `[${p.estat.toUpperCase()}] ${p.id} ${p.titol}${p.detall ? ` — ${p.detall}` : ''}${p.accio ? ` → ${p.accio}` : ''}`),
    ].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      avisa('ok', t.copiat)
    } catch {
      avisa('er', t.errorCopia)
    }
  }

  return (
    <div className="grid gap-4">
      <p className="text-text2">{t.ajuda}</p>

      {error ? <ErrorState titol={t.error} detall={error} onReintenta={() => void comprova()} /> : null}
      {carrega && !dades ? <Spinner etiqueta={t.comprovant} /> : null}

      {dades ? (
        <>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="grid gap-1" aria-live="polite">
                <div className="flex items-center gap-2">
                  <Badge to={TO[global]}><Icona nom={ICONA[global]} className="h-4 w-4" />{t.resumTitol[global]}</Badge>
                </div>
                <p className="text-[14px] text-text2">{t.resumText(comptes.er, comptes.av, comptes.ok, comptes.info)}</p>
                <p className="text-[13px] text-text2">{t.generat(hora(dades.generat))}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secundari" onClick={() => void copia()}><Icona nom="copia" className="mr-2 h-4 w-4" />{t.copia}</Button>
                <Button carregant={carrega} onClick={() => void comprova()}>{carrega ? t.comprovant : t.comprova}</Button>
              </div>
            </div>
          </Card>

          {GRUPS.map((gr) => {
            const files = proves.filter((p) => p.grup === gr)
            if (!files.length) return null
            return (
              <Card key={gr}>
                <h2 className="mb-2 text-lg font-bold">{t.grups[gr]}</h2>
                <ul className="divide-y divide-vora">
                  {files.map((p) => (
                    <li key={p.id} className="grid gap-1 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-x-4">
                      <div className="min-w-0">
                        <p className="text-[15px] font-semibold">{p.titol}</p>
                        {p.detall ? <p className="text-[14px] text-text2">{p.detall}</p> : null}
                        {p.accio ? <p className="mt-1 text-[14px]"><span className="font-semibold">{t.queFer}:</span> {p.accio}</p> : null}
                      </div>
                      <div className="sm:justify-self-end">
                        <Badge to={TO[p.estat]}><Icona nom={ICONA[p.estat]} className="h-4 w-4" />{t.estats[p.estat]}</Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            )
          })}
          <p className="text-[13px] text-text2">{t.manual}</p>
        </>
      ) : null}
    </div>
  )
}
