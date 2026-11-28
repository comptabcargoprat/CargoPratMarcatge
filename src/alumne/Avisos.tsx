import { useCallback, useEffect, useRef, useState } from 'react'
import { ca } from '../i18n/ca'
import { rpcAlumne } from '../lib/api'
import { data as formataData } from '../lib/format'
import { Badge, Button, Card, Empty, ErrorState, Spinner } from '../ui'
import Enrere from './Enrere'
import { CODIS_PERDUT, type CtxSessio } from './tipus'

type AvisFila = {
  id: string; data: string; categoria: string; comentari: string | null
  marca_indicada: 'ENTRADA' | 'SORTIDA' | null; hora_indicada: string | null
  estat: 'nou' | 'revisat'; nota_formador: string | null
}

/** S5 Els meus avisos. */
export default function Avisos({ ctx, onEnrere, onNou }: { ctx: CtxSessio; onEnrere: () => void; onNou: () => void }) {
  const [llista, setLlista] = useState<AvisFila[] | null>(null)
  const [err, setErr] = useState('')
  const [confirma, setConfirma] = useState<string | null>(null)
  const [treballant, setTreballant] = useState(false)
  const ctxRef = useRef(ctx)
  ctxRef.current = ctx

  const carrega = useCallback(async () => {
    const ctx = ctxRef.current
    setErr('')
    const r = await rpcAlumne<{ avisos: AvisFila[] }>('alumne_avisos', { p_auth: ctx.auth })
    if (r.ok) return setLlista(r.avisos)
    if (CODIS_PERDUT.includes(r.codi)) return ctx.onPerdut(r.codi, r.missatge)
    setErr(r.missatge)
  }, [])

  useEffect(() => { void carrega() }, [carrega])

  const cancela = async (id: string) => {
    setTreballant(true)
    const r = await rpcAlumne('alumne_avis_cancelar', { p_auth: ctxRef.current.auth, p_avis: id })
    setTreballant(false)
    setConfirma(null)
    if (!r.ok) setErr(r.missatge)
    await carrega()
  }

  return (
    <>
      <Enrere onClick={onEnrere} />
      <h1 className="text-2xl font-bold">{ca.alumne.avisosTitol}</h1>
      {err && <ErrorState titol={err} onReintenta={carrega} />}
      {!llista && !err && <Spinner />}
      {llista && llista.length === 0 && (
        <Empty titol={ca.alumne.avisosBuit} text={ca.alumne.avisosBuitText} accio={<Button onClick={onNou}>{ca.alumne.accAvis}</Button>} />
      )}
      {llista?.map((a) => (
        <Card key={a.id} className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold">{ca.alumne.categories[a.categoria] ?? a.categoria}</p>
            <Badge to={a.estat === 'nou' ? 'in' : 'ok'}>{a.estat === 'nou' ? ca.alumne.estNou : ca.alumne.estRevisat}</Badge>
          </div>
          <p className="text-text2">
            {formataData(a.data)}
            {a.marca_indicada && a.hora_indicada ? ` · ${a.marca_indicada === 'ENTRADA' ? ca.alumne.entrada : ca.alumne.sortida} ${a.hora_indicada}` : ''}
          </p>
          {a.comentari && <p>{a.comentari}</p>}
          {a.nota_formador && (
            <p className="rounded-xl border border-in-vora bg-in-bg p-2 text-[15px] text-in-fg">
              <span className="font-semibold">{ca.alumne.notaFormador}:</span> {a.nota_formador}
            </p>
          )}
          {a.estat === 'nou' &&
            (confirma === a.id ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[15px]">{ca.alumne.confirmaCancela}</span>
                <Button variant="perill" carregant={treballant} onClick={() => cancela(a.id)}>{ca.alumne.si}</Button>
                <Button variant="secundari" onClick={() => setConfirma(null)}>{ca.alumne.no}</Button>
              </div>
            ) : (
              <div><Button variant="secundari" onClick={() => setConfirma(a.id)}>{ca.alumne.cancela}</Button></div>
            ))}
        </Card>
      ))}
    </>
  )
}
