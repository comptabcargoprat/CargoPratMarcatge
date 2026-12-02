import { useCallback, useEffect, useMemo, useState } from 'react'
import { ca } from '../i18n/ca'
import { rpcFormador } from '../lib/api'
import { avuiIso, dataCurta } from '../lib/dates'
import { saldo } from '../lib/format'
import { imprimeixZona } from '../lib/imprimeix'
import { supabase } from '../lib/supabase'
import { Badge, Button, CampData, DataTable, Empty, ErrorState, Field, Modal, Spinner, Tabs, useToast } from '../ui'
import { missatge } from './calTipus'
import { Confirma } from './Confirma'
import { useCursos } from './Cursos'

type Alumne = { id: string; curs_id: string; nom: string; estat: 'actiu' | 'baixa'; data_inici: string | null; data_baixa: string | null }
type Resum = { pct_assistencia: number; saldo_minuts: number }
type Creat = { id: string; nom: string; pin: string }
type Rebutjat = { linia: number; nom: string; motiu: string }
type Resultat = { titol: string; creats: Creat[]; rebutjats: Rebutjat[] }
type FormEd = { id: string; nom: string; ini: string; estat: 'actiu' | 'baixa'; baixa: string }

const COLS = 'id,curs_id,nom,estat,data_inici,data_baixa'
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// F2 · Alumnes del curs triat (formador i admin)
export default function Alumnes() {
  const { curs, carregat } = useCursos()
  const avisa = useToast()
  const t = ca.alumnes
  const cursId = curs?.id ?? ''
  const [llista, setLlista] = useState<Alumne[] | null>(null)
  const [resums, setResums] = useState<Record<string, Resum>>({})
  const [error, setError] = useState('')
  const [filtre, setFiltre] = useState('actius')
  const [cerca, setCerca] = useState('')
  const [alta, setAlta] = useState<'llista' | 'un' | null>(null)
  const [resultat, setResultat] = useState<Resultat | null>(null)
  const [edit, setEdit] = useState<FormEd | null>(null)
  const [pinPer, setPinPer] = useState<Alumne | null>(null)

  const carrega = useCallback(async () => {
    if (!cursId) return
    const r = await supabase.from('alumnes').select(COLS).eq('curs_id', cursId).order('nom')
    if (r.error) return setError(r.error.message)
    setError('')
    setLlista(r.data as Alumne[])
    // Els totals són un afegit: si fallen, la llista es mostra igualment
    try {
      const rows = await rpcFormador<{ alumne_id: string; totals: Resum }[]>('f_resum_curs', { p_curs: cursId })
      setResums(Object.fromEntries(rows.map((x) => [x.alumne_id, x.totals])))
    } catch {
      setResums({})
    }
  }, [cursId])

  useEffect(() => {
    setLlista(null)
    void carrega()
  }, [carrega])

  const visibles = useMemo(() => {
    const q = norm(cerca.trim())
    return (llista ?? []).filter((a) => (filtre === 'tots' || (filtre === 'actius' ? a.estat === 'actiu' : a.estat === 'baixa')) && (!q || norm(a.nom).includes(q)))
  }, [llista, filtre, cerca])

  if (!carregat) return <Spinner etiqueta={ca.comu.carregant} />
  if (!curs) return <Empty titol={ca.formador.senseCursos} text={ca.formador.senseCursosText} />
  if (error) return <ErrorState titol={t.errorCarrega} detall={error} onReintenta={() => void carrega()} />
  if (!llista) return <Spinner etiqueta={ca.comu.carregant} />

  const obreEdicio = (a: Alumne, estat?: 'actiu' | 'baixa') =>
    setEdit({ id: a.id, nom: a.nom, ini: a.data_inici ?? '', estat: estat ?? a.estat, baixa: a.data_baixa ?? (estat === 'baixa' ? avuiIso() : '') })

  const reseteja = async () => {
    if (!pinPer) return
    const a = pinPer
    setPinPer(null)
    try {
      const pin = await rpcFormador<string>('f_alumne_pin_reset', { p_id: a.id })
      setResultat({ titol: t.pinNou(a.nom), creats: [{ id: a.id, nom: a.nom, pin }], rebutjats: [] })
    } catch (e) {
      avisa('er', missatge(e, ca.comu.errorGeneric))
    }
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t.titol}</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="secundari" onClick={() => setAlta('llista')}>{t.importa}</Button>
          <Button onClick={() => setAlta('un')}>{t.nou}</Button>
        </div>
      </div>

      {llista.length === 0 ? (
        <Empty titol={t.buit} text={t.buitText} accio={<Button onClick={() => setAlta('llista')}>{t.importa}</Button>} />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <Field className="min-w-56 flex-1" etiqueta={t.cerca} type="search" value={cerca} onChange={(e) => setCerca(e.target.value)} />
            <div className="overflow-x-auto" aria-label={t.filtre}>
              <Tabs
                pestanyes={[{ id: 'actius', etiqueta: t.actius }, { id: 'baixes', etiqueta: t.baixes }, { id: 'tots', etiqueta: t.tots }]}
                actiu={filtre}
                onCanvi={setFiltre}
              />
            </div>
          </div>
          {visibles.length === 0 ? (
            <Empty titol={t.sensePerFiltre} />
          ) : (
            <DataTable
              files={visibles}
              id={(a) => a.id}
              columnes={[
                {
                  clau: 'nom', titol: t.colNom,
                  cel: (a) => (
                    <span className="inline-flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{a.nom}</span>
                      {!a.data_inici ? <Badge to="av">{t.sensInici}</Badge> : null}
                    </span>
                  ),
                },
                { clau: 'estat', titol: t.colEstat, cel: (a) => <Badge to={a.estat === 'actiu' ? 'ok' : 'ne'}>{a.estat === 'actiu' ? t.actiu : t.baixa}</Badge> },
                { clau: 'assist', titol: t.colAssist, cel: (a) => (resums[a.id] ? `${resums[a.id].pct_assistencia} %` : '—') },
                { clau: 'saldo', titol: t.colSaldo, cel: (a) => (resums[a.id] ? <span className="hora">{saldo(resums[a.id].saldo_minuts)}</span> : '—') },
                {
                  clau: 'accions', titol: t.colAccions, dreta: true,
                  cel: (a) => (
                    <span className="inline-flex flex-wrap justify-end gap-2">
                      <Button variant="secundari" onClick={() => obreEdicio(a)}>{t.edita}</Button>
                      <Button variant="secundari" onClick={() => setPinPer(a)}>{t.pin}</Button>
                      <Button variant="fantasma" onClick={() => obreEdicio(a, a.estat === 'actiu' ? 'baixa' : 'actiu')}>{a.estat === 'actiu' ? t.donaBaixa : t.reactiva}</Button>
                    </span>
                  ),
                },
              ]}
            />
          )}
        </>
      )}

      <Modal obert={alta !== null} titol={alta === 'un' ? t.altaTitol : t.impTitol} onTanca={() => setAlta(null)}>
        {alta ? (
          <FormAlta
            mode={alta}
            cursId={curs.id}
            cursNom={curs.nom}
            onTanca={() => setAlta(null)}
            onFet={(r) => {
              setAlta(null)
              setResultat({ titol: t.resTitol, ...r })
              void carrega()
            }}
          />
        ) : null}
      </Modal>

      <Modal obert={edit !== null} titol={t.edTitol} onTanca={() => setEdit(null)}>
        {edit ? (
          <FormEdicio
            f={edit}
            cursId={curs.id}
            onTanca={() => setEdit(null)}
            onFet={() => {
              setEdit(null)
              avisa('ok', t.edDesat)
              void carrega()
            }}
          />
        ) : null}
      </Modal>

      <Confirma obert={pinPer !== null} titol={t.pinTitol} text={pinPer ? t.pinText(pinPer.nom) : ''} si={t.pinSi} onSi={() => void reseteja()} onNo={() => setPinPer(null)} />

      <Modal obert={resultat !== null} titol={resultat?.titol ?? ''} onTanca={() => setResultat(null)}>
        {resultat ? <Resultats r={resultat} onTanca={() => setResultat(null)} /> : null}
      </Modal>

      {/* Full imprimible: viu fora del modal perquè només es vegi aquesta zona en imprimir */}
      {resultat && resultat.creats.length > 0 ? (
        <div className="zona-impressio llista" aria-hidden="true">
          <h1 className="text-2xl font-bold">{t.resCapitol(curs.nom, dataCurta(avuiIso()))}</h1>
          <p>{t.resNota}</p>
          <table>
            <thead><tr><th>{t.resNom}</th><th>{t.resPin}</th></tr></thead>
            <tbody>
              {resultat.creats.map((c) => <tr key={c.id}><td>{c.nom}</td><td className="pin">{c.pin}</td></tr>)}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  )
}

function FormAlta({ mode, cursId, cursNom, onTanca, onFet }: {
  mode: 'llista' | 'un'; cursId: string; cursNom: string; onTanca: () => void; onFet: (r: { creats: Creat[]; rebutjats: Rebutjat[] }) => void
}) {
  const t = ca.alumnes
  const [text, setText] = useState('')
  const [ini, setIni] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [desant, setDesant] = useState(false)

  const desa = async () => {
    const e: Record<string, string> = {}
    const noms = mode === 'un' ? text.replace(/\s+/g, ' ').trim() : text.trim()
    if (!noms) e.text = t.impNomFalta
    if (!ini) e.ini = t.impIniciFalta
    setErrors(e)
    if (Object.keys(e).length) return
    setDesant(true)
    try {
      const r = await rpcFormador<{ creats: Creat[]; rebutjats: Rebutjat[] }>('f_alumnes_importar', { p_curs: cursId, p_text: noms, p_data_inici: ini })
      onFet(r)
      return
    } catch (er) {
      setErrors({ general: missatge(er, ca.comu.errorGeneric) })
    }
    setDesant(false)
  }

  return (
    <div className="grid gap-4">
      {errors.general ? <p role="alert" className="rounded-xl border border-er-vora bg-er-bg p-3 font-semibold text-er-fg">{errors.general}</p> : null}
      <p className="text-text2">{mode === 'llista' ? t.impText : t.impCurs(cursNom)}</p>
      {mode === 'llista' ? (
        <div>
          <label htmlFor="imp-text" className="mb-1 block text-[15px] font-semibold">{t.impLlista}</label>
          <textarea
            id="imp-text"
            rows={8}
            className={`w-full rounded-xl border bg-fons p-3 text-[16px] text-text ${errors.text ? 'border-er-vora' : 'border-vora'}`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-invalid={errors.text ? true : undefined}
          />
          {errors.text ? <p className="mt-1 text-[13px] font-semibold text-er-fg">{errors.text}</p> : <p className="mt-1 text-[13px] text-text2">{t.impCurs(cursNom)}</p>}
        </div>
      ) : (
        <Field etiqueta={t.impNom} value={text} maxLength={120} error={errors.text} onChange={(e) => setText(e.target.value)} />
      )}
      <CampData etiqueta={t.impInici} valor={ini} ajuda={t.impIniciAjuda} error={errors.ini} onCanvi={setIni} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secundari" onClick={onTanca}>{ca.comu.cancela}</Button>
        <Button carregant={desant} onClick={() => void desa()}>{t.impEnvia}</Button>
      </div>
    </div>
  )
}

function FormEdicio({ f, cursId, onTanca, onFet }: { f: FormEd; cursId: string; onTanca: () => void; onFet: () => void }) {
  const t = ca.alumnes
  const [form, setForm] = useState(f)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [desant, setDesant] = useState(false)

  const desa = async () => {
    const e: Record<string, string> = {}
    if (form.nom.trim().length < 2) e.nom = t.edNomFalta
    if (!form.ini) e.ini = t.impIniciFalta
    if (form.estat === 'baixa') {
      if (!form.baixa) e.baixa = t.edBaixaFalta
      else if (form.ini && form.baixa < form.ini) e.baixa = t.edOrdre
    }
    setErrors(e)
    if (Object.keys(e).length) return
    setDesant(true)
    try {
      await rpcFormador('f_alumne_desar', {
        p_id: form.id, p_nom: form.nom.trim(), p_curs: cursId, p_data_inici: form.ini,
        p_data_baixa: form.estat === 'baixa' ? form.baixa : null, p_estat: form.estat,
      })
      onFet()
      return
    } catch (er) {
      setErrors({ general: missatge(er, ca.comu.errorGeneric) })
    }
    setDesant(false)
  }

  return (
    <div className="grid gap-4">
      {errors.general ? <p role="alert" className="rounded-xl border border-er-vora bg-er-bg p-3 font-semibold text-er-fg">{errors.general}</p> : null}
      <Field etiqueta={t.edNom} value={form.nom} maxLength={120} error={errors.nom} onChange={(e) => setForm({ ...form, nom: e.target.value })} />
      <CampData etiqueta={t.edInici} valor={form.ini} error={errors.ini} onCanvi={(v) => setForm({ ...form, ini: v })} />
      <fieldset>
        <legend className="mb-1 text-[15px] font-semibold">{t.edEstat}</legend>
        {(['actiu', 'baixa'] as const).map((v) => (
          <label key={v} className="flex min-h-11 items-center gap-3">
            <input type="radio" name="estat-alumne" className="h-5 w-5 accent-primari" checked={form.estat === v} onChange={() => setForm({ ...form, estat: v, baixa: v === 'baixa' && !form.baixa ? avuiIso() : form.baixa })} />
            <span className="text-[15px]">{v === 'actiu' ? t.actiu : t.baixa}</span>
          </label>
        ))}
      </fieldset>
      {form.estat === 'baixa' ? (
        <>
          <CampData etiqueta={t.edBaixa} valor={form.baixa} error={errors.baixa} onCanvi={(v) => setForm({ ...form, baixa: v })} />
          <p className="text-[13px] text-text2">{t.edBaixaAvis}</p>
        </>
      ) : f.estat === 'baixa' ? (
        <p className="text-[13px] text-text2">{t.edReactiva}</p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secundari" onClick={onTanca}>{ca.comu.cancela}</Button>
        <Button carregant={desant} onClick={() => void desa()}>{ca.comu.desa}</Button>
      </div>
    </div>
  )
}

function Resultats({ r, onTanca }: { r: Resultat; onTanca: () => void }) {
  const t = ca.alumnes
  const avisa = useToast()
  const copia = async () => {
    try {
      await navigator.clipboard.writeText(r.creats.map((c) => `${c.nom}\t${c.pin}`).join('\n'))
      avisa('ok', t.resCopiat)
    } catch {
      avisa('er', ca.comu.errorGeneric)
    }
  }
  return (
    <div className="grid gap-4">
      {r.creats.length > 0 ? (
        <>
          <p role="status" className="rounded-xl border border-av-vora bg-av-bg p-3 font-semibold text-av-fg">{t.resAvis}</p>
          <p className="font-semibold">{t.resCreats(r.creats.length)}</p>
          <ul className="grid gap-1">
            {r.creats.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-vora bg-targeta px-3 py-2">
                <span>{c.nom}</span>
                <span className="hora text-lg font-bold tracking-widest">{c.pin}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {r.rebutjats.length > 0 ? (
        <>
          <p className="font-semibold text-er-fg">{t.resRebutjats(r.rebutjats.length)}</p>
          <ul className="grid gap-1">
            {r.rebutjats.map((x) => (
              <li key={`${x.linia}-${x.nom}`} className="rounded-xl border border-er-vora bg-er-bg px-3 py-2 text-er-fg">
                <span className="font-semibold">{t.resLinia(x.linia)} · {x.nom}</span>
                <span className="block text-[13px]">{x.motiu}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        {r.creats.length > 0 ? (
          <>
            <Button variant="secundari" onClick={() => void copia()}>{t.resCopia}</Button>
            <Button variant="secundari" onClick={imprimeixZona}>{t.resImprimeix}</Button>
          </>
        ) : null}
        <Button onClick={onTanca}>{r.creats.length > 0 ? t.resTanca : ca.comu.tanca}</Button>
      </div>
    </div>
  )
}
