import { useCallback, useEffect, useState } from 'react'
import { ca } from '../i18n/ca'
import { rpcFormador } from '../lib/api'
import { supabase } from '../lib/supabase'
import { Badge, Button, DataTable, Empty, ErrorState, Field, Modal, Select, Spinner, useToast } from '../ui'
import { useAuth } from './Auth'
import { missatge } from './calTipus'

type F = { id: string; email: string; nom: string; rol: 'admin' | 'formador'; actiu: boolean; darrer_acces: string | null }
type Resultat = { afegits: string[]; rebutjats: { linia: string; motiu: string }[] }

const t = ca.formadorsPantalla
const dataHora = (iso: string) =>
  new Intl.DateTimeFormat('ca-ES', { timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso))

const SelRol = ({ valor, onCanvi }: { valor: 'admin' | 'formador'; onCanvi: (v: 'admin' | 'formador') => void }) => (
  <Select etiqueta={t.rol} value={valor} onChange={(e) => onCanvi(e.target.value as 'admin' | 'formador')}>
    <option value="formador">{t.formador}</option>
    <option value="admin">{t.admin}</option>
  </Select>
)

/** F9 · Formadors (admin): llista, alta, importació massiva, rol i activació. */
export default function Formadors() {
  const { formador } = useAuth()
  const avisa = useToast()
  const [llista, setLlista] = useState<F[] | null>(null)
  const [dominis, setDominis] = useState<string[]>([])
  const [error, setError] = useState('')

  const [alta, setAlta] = useState(false)
  const [aCorreu, setACorreu] = useState('')
  const [aNom, setANom] = useState('')
  const [aRol, setARol] = useState<'admin' | 'formador'>('formador')

  const [importa, setImporta] = useState(false)
  const [iText, setIText] = useState('')
  const [iRol, setIRol] = useState<'admin' | 'formador'>('formador')
  const [resultat, setResultat] = useState<Resultat | null>(null)

  const [edita, setEdita] = useState<F | null>(null)
  const [eNom, setENom] = useState('')
  const [eRol, setERol] = useState<'admin' | 'formador'>('formador')
  const [eActiu, setEActiu] = useState(true)

  const [errForm, setErrForm] = useState('')
  const [desant, setDesant] = useState(false)

  const carrega = useCallback(async () => {
    const [r, c] = await Promise.all([
      supabase.from('formadors').select('id,email,nom,rol,actiu,darrer_acces').order('nom'),
      supabase.from('config').select('domini_formadors').eq('id', 1).maybeSingle(),
    ])
    if (r.error) {
      setError(r.error.message)
      return
    }
    setError('')
    setLlista(r.data as F[])
    const d = (c.data as { domini_formadors?: string[] } | null)?.domini_formadors
    if (Array.isArray(d)) setDominis(d)
  }, [])

  useEffect(() => {
    void carrega()
  }, [carrega])

  const obreAlta = () => {
    setACorreu('')
    setANom('')
    setARol('formador')
    setErrForm('')
    setAlta(true)
  }
  const desaAlta = async () => {
    if (!aCorreu.trim()) return setErrForm(t.correuObligatori)
    setDesant(true)
    setErrForm('')
    try {
      await rpcFormador('f_formador_alta', { p_email: aCorreu.trim(), p_nom: aNom.trim(), p_rol: aRol })
      avisa('ok', t.afegit)
      setAlta(false)
      await carrega()
    } catch (e) {
      setErrForm(missatge(e, ca.comu.errorGeneric))
    } finally {
      setDesant(false)
    }
  }

  const obreImporta = () => {
    setIText('')
    setIRol('formador')
    setResultat(null)
    setErrForm('')
    setImporta(true)
  }
  const desaImporta = async () => {
    if (!iText.trim()) return setErrForm(t.importaBuit)
    setDesant(true)
    setErrForm('')
    try {
      const r = await rpcFormador<Resultat>('f_formadors_importar', { p_text: iText, p_rol: iRol })
      setResultat(r)
      await carrega()
    } catch (e) {
      setErrForm(missatge(e, ca.comu.errorGeneric))
    } finally {
      setDesant(false)
    }
  }

  const obreEdita = (f: F) => {
    setEdita(f)
    setENom(f.nom)
    setERol(f.rol)
    setEActiu(f.actiu)
    setErrForm('')
  }
  const desaEdita = async () => {
    if (!edita) return
    if (edita.id === formador?.id && (eRol !== 'admin' || !eActiu)) return setErrForm(t.tuMateix)
    setDesant(true)
    setErrForm('')
    try {
      await rpcFormador('f_formador_editar', { p_id: edita.id, p_nom: eNom.trim(), p_rol: eRol, p_actiu: eActiu })
      avisa('ok', t.desat)
      setEdita(null)
      await carrega()
    } catch (e) {
      setErrForm(missatge(e, ca.comu.errorGeneric))
    } finally {
      setDesant(false)
    }
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">{t.titol}</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="secundari" onClick={obreImporta}>{t.importa}</Button>
          <Button onClick={obreAlta}>{t.alta}</Button>
        </div>
      </div>
      <p className="text-text2">{t.ajuda}{dominis.length > 0 ? ` ${t.dominis(dominis.join(', '))}` : ''}</p>

      {error && !llista ? <ErrorState titol={t.errorCarrega} detall={error} onReintenta={() => void carrega()} /> : null}
      {!llista && !error ? <Spinner etiqueta={ca.comu.carregant} /> : null}
      {llista && llista.length === 0 ? <Empty titol={t.cap} /> : null}
      {llista && llista.length > 0 ? (
        <DataTable imprimible={{ titol: ca.impressio.titols.formadors }}
          files={llista}
          id={(f) => f.id}
          columnes={[
            { clau: 'nom', titol: t.colNom, valor: (f) => f.nom, cel: (f) => <span className="font-semibold">{f.nom}{f.id === formador?.id ? <span className="font-normal text-text2"> {t.jo}</span> : null}</span> },
            { clau: 'correu', titol: t.colCorreu, valor: (f) => f.email, cel: (f) => <span className="break-all">{f.email}</span> },
            { clau: 'rol', titol: t.colRol, valor: (f) => (f.rol === 'admin' ? t.admin : t.formador), cel: (f) => <Badge to={f.rol === 'admin' ? 'in' : 'ne'}>{f.rol === 'admin' ? t.admin : t.formador}</Badge> },
            { clau: 'estat', titol: t.colEstat, valor: (f) => (f.actiu ? t.actiu : t.inactiu), cel: (f) => <Badge to={f.actiu ? 'ok' : 'er'}>{f.actiu ? t.actiu : t.inactiu}</Badge> },
            { clau: 'acces', titol: t.colAcces, valor: (f) => (f.darrer_acces ? dataHora(f.darrer_acces) : t.mai), ordre: (f) => f.darrer_acces ?? '', cel: (f) => (f.darrer_acces ? dataHora(f.darrer_acces) : <span className="text-text2">{t.mai}</span>) },
            { clau: 'accio', titol: t.colAccio, dreta: true, cel: (f) => <Button mida="petit" variant="secundari" onClick={() => obreEdita(f)}>{t.edita}</Button> },
          ]}
        />
      ) : null}

      <Modal obert={alta} titol={t.altaTitol} onTanca={() => setAlta(false)}>
        <div className="grid gap-3">
          <Field etiqueta={t.correu} type="email" autoComplete="off" value={aCorreu} onChange={(e) => setACorreu(e.target.value)} />
          <Field etiqueta={t.nom} ajuda={t.nomAjuda} value={aNom} onChange={(e) => setANom(e.target.value)} maxLength={80} />
          <SelRol valor={aRol} onCanvi={setARol} />
          <p className="text-[13px] text-text2">{t.altaAjuda}</p>
          {errForm ? <p role="alert" className="text-[13px] font-semibold text-er-fg">{errForm}</p> : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secundari" onClick={() => setAlta(false)}>{ca.comu.cancela}</Button>
            <Button carregant={desant} onClick={() => void desaAlta()}>{ca.comu.desa}</Button>
          </div>
        </div>
      </Modal>

      <Modal obert={importa} titol={t.importaTitol} onTanca={() => setImporta(false)}>
        <div className="grid gap-3">
          {!resultat ? (
            <>
              <p className="text-text2">{t.importaAjuda}</p>
              <div>
                <label htmlFor="imp-formadors" className="mb-1 block text-[15px] font-semibold">{t.importaText}</label>
                <textarea id="imp-formadors" rows={6} value={iText} placeholder={t.importaExemple} onChange={(e) => setIText(e.target.value)} className="w-full rounded-xl border border-vora bg-fons p-3 text-[16px] text-text placeholder:text-text2" />
              </div>
              <SelRol valor={iRol} onCanvi={setIRol} />
              {errForm ? <p role="alert" className="text-[13px] font-semibold text-er-fg">{errForm}</p> : null}
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="secundari" onClick={() => setImporta(false)}>{ca.comu.cancela}</Button>
                <Button carregant={desant} onClick={() => void desaImporta()}>{t.importa}</Button>
              </div>
            </>
          ) : (
            <>
              <p role="status" className="font-semibold">{t.importaResultat(resultat.afegits.length, resultat.rebutjats.length)}</p>
              {resultat.rebutjats.length > 0 ? (
                <div className="grid gap-2">
                  <p className="font-semibold">{t.importaRebutjats}</p>
                  <ul className="grid gap-2">
                    {resultat.rebutjats.map((r, i) => (
                      <li key={i} className="rounded-xl border border-er-vora bg-er-bg p-2 text-er-fg">
                        <span className="break-all font-semibold">{r.linia}</span><br />{r.motiu}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="flex justify-end"><Button onClick={() => setImporta(false)}>{t.importaTanca}</Button></div>
            </>
          )}
        </div>
      </Modal>

      <Modal obert={edita !== null} titol={t.editaTitol} onTanca={() => setEdita(null)}>
        {edita ? (
          <div className="grid gap-3">
            <Field etiqueta={t.correu} ajuda={t.editaCorreuAjuda} value={edita.email} readOnly />
            <Field etiqueta={t.nom} value={eNom} onChange={(e) => setENom(e.target.value)} maxLength={80} />
            <SelRol valor={eRol} onCanvi={setERol} />
            <label className="inline-flex min-h-11 items-center gap-2 text-[15px]">
              <input type="checkbox" checked={eActiu} onChange={(e) => setEActiu(e.target.checked)} className="size-5" />
              {t.actiuCamp}
            </label>
            {errForm ? <p role="alert" className="text-[13px] font-semibold text-er-fg">{errForm}</p> : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secundari" onClick={() => setEdita(null)}>{ca.comu.cancela}</Button>
              <Button carregant={desant} onClick={() => void desaEdita()}>{ca.comu.desa}</Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
