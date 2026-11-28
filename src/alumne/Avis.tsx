import { useEffect, useState } from 'react'
import { ca } from '../i18n/ca'
import { configPublica, rpcAlumne, type ConfigPublica } from '../lib/api'
import { data as formataData } from '../lib/format'
import { Button, Card, Icona, Select } from '../ui'
import { CODIS_PERDUT, sumaDies, type CtxSessio, type Estat, type PreAvis } from './tipus'

const CATEGORIES = ['oblit_marcatge', 'absencia_justificada', 'retard', 'sortida_anticipada', 'gestio_oficial', 'altres']

/** S3 Nou avís. */
export default function Avis({ ctx, estat, pre, onEnrere }: { ctx: CtxSessio; estat: Estat; pre: PreAvis; onEnrere: () => void }) {
  const avui = estat.avui.dia
  const [cfg, setCfg] = useState<Pick<ConfigPublica, 'avis_max_caracters' | 'avis_dies_enrere' | 'avis_dies_endavant'>>({
    avis_max_caracters: 120, avis_dies_enrere: 7, avis_dies_endavant: 30,
  })
  const [dia, setDia] = useState(avui)
  const [cat, setCat] = useState(pre.categoria ?? '')
  const [marca, setMarca] = useState<'ENTRADA' | 'SORTIDA' | ''>(pre.marca ?? '')
  const [hh, setHh] = useState('')
  const [mm, setMm] = useState('')
  const hora = hh && mm ? `${hh}:${mm}` : ''
  const [com, setCom] = useState('')
  const [err, setErr] = useState('')
  const [carregant, setCarregant] = useState(false)
  const [fet, setFet] = useState(false)

  useEffect(() => {
    configPublica().then(setCfg).catch(() => { /* valors per defecte */ })
  }, [])

  const min = sumaDies(avui, -cfg.avis_dies_enrere)
  const max = sumaDies(avui, cfg.avis_dies_endavant)
  const oblit = cat === 'oblit_marcatge'
  const dies: string[] = []
  for (let d = min; d <= max; d = sumaDies(d, 1)) dies.push(d)
  const p2 = (n: number) => String(n).padStart(2, '0')

  const envia = async () => {
    setErr('')
    if (!cat) return setErr(ca.alumne.avisCategoria)
    if (oblit && (!marca || !hora)) return setErr(ca.alumne.avisFalta)
    setCarregant(true)
    const r = await rpcAlumne('alumne_avis_crear', {
      p_auth: ctx.auth,
      p_data: dia,
      p_categoria: cat,
      p_comentari: com.trim() || null,
      p_marca: oblit ? marca : null,
      p_hora: oblit ? hora : null,
    })
    setCarregant(false)
    if (r.ok) return setFet(true)
    if (CODIS_PERDUT.includes(r.codi)) return ctx.onPerdut(r.codi, r.missatge)
    setErr(r.missatge)
  }

  if (fet) {
    return (
      <Card>
        <div role="status" className="flex flex-col items-center gap-3 py-4 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full border-2 border-ok-vora bg-ok-bg text-ok-fg"><Icona nom="ok" className="h-8 w-8" /></span>
          <p className="text-xl font-bold">{ca.alumne.avisFet}</p>
          <p className="text-text2">{ca.alumne.avisFetText}</p>
          <Button onClick={onEnrere}>{ca.alumne.torna2}</Button>
        </div>
      </Card>
    )
  }

  return (
    <>
      <h1 className="text-2xl font-bold">{ca.alumne.avisTitol}</h1>
      <p className="text-text2">{ca.alumne.avisIntro}</p>
      <Card className="flex flex-col gap-4">
        <Select etiqueta={ca.alumne.avisData} ajuda={ca.alumne.avisRang(formataData(min), formataData(max))} value={dia} onChange={(e) => setDia(e.target.value)}>
          {dies.map((d) => (
            <option key={d} value={d}>{formataData(d)}{d === avui ? ` · ${ca.alumne.avui}` : ''}</option>
          ))}
        </Select>

        <fieldset>
          <legend className="mb-1 text-[15px] font-semibold">{ca.alumne.avisCategoria}</legend>
          <div className="grid gap-2">
            {CATEGORIES.map((c) => (
              <label key={c} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 ${cat === c ? 'border-marca bg-elevat font-semibold' : 'border-vora'}`}>
                <input type="radio" name="categoria" value={c} checked={cat === c} onChange={() => setCat(c)} className="h-4 w-4 accent-[#0095D6]" />
                {ca.alumne.categories[c]}
              </label>
            ))}
          </div>
        </fieldset>

        {oblit && (
          <div className="grid gap-3">
            <fieldset>
              <legend className="mb-1 text-[15px] font-semibold">{ca.alumne.avisMarca}</legend>
              <div className="grid grid-cols-2 gap-2">
                {(['ENTRADA', 'SORTIDA'] as const).map((m) => (
                  <label key={m} className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl border px-3 ${marca === m ? 'border-marca bg-elevat font-semibold' : 'border-vora'}`}>
                    <input type="radio" name="marca" value={m} checked={marca === m} onChange={() => setMarca(m)} className="sr-only" />
                    {m === 'ENTRADA' ? ca.alumne.entrada : ca.alumne.sortida}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-1 text-[15px] font-semibold">{ca.alumne.avisHora}</legend>
              <div className="grid grid-cols-2 gap-2">
                <Select aria-label={ca.alumne.hores} value={hh} onChange={(e) => setHh(e.target.value)}>
                  <option value="">{ca.alumne.hores}</option>
                  {Array.from({ length: 24 }, (_, i) => <option key={i} value={p2(i)}>{p2(i)}</option>)}
                </Select>
                <Select aria-label={ca.alumne.minuts} value={mm} onChange={(e) => setMm(e.target.value)}>
                  <option value="">{ca.alumne.minuts}</option>
                  {Array.from({ length: 12 }, (_, i) => <option key={i} value={p2(i * 5)}>{p2(i * 5)}</option>)}
                </Select>
              </div>
            </fieldset>
          </div>
        )}

        <div>
          <label htmlFor="com" className="mb-1 block text-[15px] font-semibold">{ca.alumne.avisComentari}</label>
          <p className="mb-2 flex items-start gap-2 rounded-xl border border-av-vora bg-av-bg p-2 text-[13px] font-semibold text-av-fg">
            <Icona nom="alerta" className="mt-0.5 h-4 w-4 shrink-0" />
            {ca.alumne.avisSalut}
          </p>
          <textarea
            id="com" rows={3} value={com} maxLength={cfg.avis_max_caracters}
            onChange={(e) => setCom(e.target.value)}
            className="w-full rounded-xl border border-vora bg-fons p-3 text-[16px] text-text"
          />
          <p className="hora mt-1 text-right text-[13px] text-text2" aria-live="polite">{com.length}/{cfg.avis_max_caracters}</p>
        </div>

        {err && (
          <p role="alert" className="flex items-start gap-2 text-[15px] font-semibold text-er-fg">
            <Icona nom="alerta" className="mt-1 h-4 w-4 shrink-0" />{err}
          </p>
        )}
        <Button carregant={carregant} onClick={envia}>{ca.alumne.avisEnvia}</Button>
        <Button variant="fantasma" onClick={onEnrere}>{ca.alumne.enrere}</Button>
      </Card>
    </>
  )
}
