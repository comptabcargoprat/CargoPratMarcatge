import { useEffect, useState } from 'react'
import { ca } from '../i18n/ca'
import { rpcAlumne } from '../lib/api'
import { Badge, Button, Card, Field, Icona } from '../ui'
import Rellotge from './Rellotge'
import { CODIS_PERDUT, type CtxSessio, type Estat, type PreAvis, type Vista } from './tipus'

type Resultat = { ok: true; tipus: 'ENTRADA' | 'SORTIDA'; hora: string } | { ok: false; codi: string; missatge: string }

/** S2 Menú principal + S2b Confirmació de marcatge. */
export default function Menu({
  ctx, estat, onRefresca, onObre, onTanca,
}: {
  ctx: CtxSessio
  estat: Estat
  onRefresca: () => Promise<void>
  onObre: (v: Vista, p?: PreAvis) => void
  onTanca?: () => void
}) {
  const [carregant, setCarregant] = useState(false)
  const [res, setRes] = useState<Resultat | null>(null)
  const [codi, setCodi] = useState('')
  const [errCodi, setErrCodi] = useState('')

  // Confirmació correcta: torna al menú als 3 s (al PC, tanca la sessió).
  useEffect(() => {
    if (!res || !res.ok) return
    const id = setTimeout(() => {
      setRes(null)
      if (onTanca) onTanca()
      else void onRefresca()
    }, 3000)
    return () => clearTimeout(id)
  }, [res, onTanca, onRefresca])

  const marca = async () => {
    setErrCodi('')
    if (estat.codi_dia_requerit && !/^\d{4}$/.test(codi.trim())) {
      setErrCodi(ca.alumne.codiDiaFalta)
      return
    }
    setCarregant(true)
    const r = await rpcAlumne<{ tipus: 'ENTRADA' | 'SORTIDA'; hora: string }>('alumne_fitxar', {
      p_auth: ctx.auth,
      p_tipus: estat.accio_seguent,
      p_codi_dia: estat.codi_dia_requerit ? codi.trim() : null,
    })
    setCarregant(false)
    if (!r.ok && CODIS_PERDUT.includes(r.codi)) return ctx.onPerdut(r.codi, r.missatge)
    setRes(r as Resultat)
    setCodi('')
  }

  const tancaError = () => { setRes(null); void onRefresca() }

  // S2b: resultat del marcatge
  if (res) {
    return res.ok ? (
      <Card className="text-center" >
        <div role="status" aria-live="polite" className="flex flex-col items-center gap-3 py-6">
          <span className={`grid h-16 w-16 place-items-center rounded-full border-2 ${res.tipus === 'ENTRADA' ? 'border-ok-vora bg-ok-bg text-ok-fg' : 'border-av-vora bg-av-bg text-av-fg'}`}>
            <Icona nom="ok" className="h-9 w-9" />
          </span>
          <p className="text-xl font-bold">{ca.alumne.marcat(res.tipus, res.hora)}</p>
          <p className="text-text2">{ca.alumne.torna}</p>
        </div>
      </Card>
    ) : (
      <Card>
        <div role="alert" aria-live="assertive" className="flex flex-col gap-3">
          <p className="flex items-start gap-2 font-bold text-er-fg">
            <Icona nom="alerta" className="mt-1 h-5 w-5 shrink-0" />
            {res.missatge}
          </p>
          {res.codi === 'ENTRADA_TARD' && (
            <Button onClick={() => onObre('avis', { categoria: 'oblit_marcatge', marca: 'ENTRADA' })}>{ca.alumne.crearAvis}</Button>
          )}
          <Button variant="secundari" onClick={tancaError}>{ca.alumne.torna2}</Button>
        </div>
      </Card>
    )
  }

  const a = estat.avui
  const entrar = estat.accio_seguent === 'ENTRADA'
  const nSense = estat.sense_sortida_dies.length

  return (
    <>
      <div>
        <h1 className="text-2xl font-bold">{ca.alumne.hola(estat.alumne.nom)}</h1>
        <p className="text-[13px] text-text2">
          {ca.alumne.horaServidor}: <Rellotge base={estat.hora_servidor} />
        </p>
      </div>

      <Card>
        <p className="mb-3 flex flex-wrap items-center gap-2">
          <Badge to={estat.dins ? 'ok' : 'ne'}>{estat.dins ? ca.alumne.dins : ca.alumne.fora}</Badge>
          <span className="text-text2">
            {a.lectiu && a.hora_inici && a.hora_fi ? ca.alumne.horari(a.hora_inici, a.hora_fi) : estat.alumne.baixa || !estat.alumne.curs ? a.motiu : ca.alumne.noLectiu(a.motiu)}
          </span>
        </p>

        {estat.codi_dia_requerit && a.lectiu && (
          <Field
            etiqueta={ca.alumne.codiDia}
            ajuda={ca.alumne.codiDiaAjuda}
            error={errCodi || undefined}
            value={codi}
            onChange={(e) => setCodi(e.target.value.replace(/\D/g, '').slice(0, 4))}
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            className="mb-3"
          />
        )}

        <Button mida="gran" carregant={carregant} disabled={!a.lectiu} onClick={marca}>
          {entrar ? ca.alumne.marcaEntrada : ca.alumne.marcaSortida}
        </Button>
      </Card>

      {nSense > 0 && (
        <Card className="border-pe-vora bg-pe-bg">
          <p className="flex items-start gap-2 font-semibold text-pe-fg">
            <Icona nom="espera" className="mt-1 h-5 w-5 shrink-0" />
            {ca.alumne.senseSortidaAvis(nSense)}
          </p>
          <p className="mt-1 text-[13px] text-pe-fg">{ca.alumne.senseSortidaText}</p>
          <div className="mt-3"><Button variant="secundari" onClick={() => onObre('historial')}>{ca.alumne.veure}</Button></div>
        </Card>
      )}

      <Card>
        <h2 className="mb-2 font-bold">{ca.alumne.marquesAvui}</h2>
        {estat.marques_avui.length === 0 ? (
          <p className="text-text2">{ca.alumne.capMarca}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {estat.marques_avui.map((m, i) => (
              <li key={i} className="flex items-center justify-between">
                <Badge to={m.tipus === 'ENTRADA' ? 'ok' : 'av'}>{m.tipus === 'ENTRADA' ? ca.alumne.entrada : ca.alumne.sortida}</Badge>
                <span className="hora text-lg">{m.hora}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <nav aria-label="Accions" className="flex flex-col gap-2">
        <Button variant="secundari" onClick={() => onObre('avis')}>{ca.alumne.accAvis}</Button>
        <Button variant="secundari" onClick={() => onObre('historial')}>{ca.alumne.accHistorial}</Button>
        <Button variant="secundari" onClick={() => onObre('avisos')}>{ca.alumne.accAvisos}</Button>
        {onTanca && <Button variant="fantasma" onClick={onTanca}>{ca.alumne.tancaSessio}</Button>}
      </nav>
    </>
  )
}
