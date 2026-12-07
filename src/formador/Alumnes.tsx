import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ca } from '../i18n/ca'
import { rpcFormador } from '../lib/api'
import { avuiIso, dataCurta } from '../lib/dates'
import { saldo } from '../lib/format'
import { imprimeixZona } from '../lib/imprimeix'
import { supabase } from '../lib/supabase'
import { Badge, Button, CampData, DataTable, Empty, ErrorState, Field, Modal, Select, Spinner, Tabs, useToast } from '../ui'
import { missatge } from './calTipus'
import { useAuth } from './Auth'
import { Confirma } from './Confirma'
import { useCursos, type Curs } from './Cursos'
import { useEstat } from './estat'
import { CAP, TOTS, useFiltreCurs } from './filtreCurs'
import { FranjaCurs } from './FranjaCurs'

type Alumne = { id: string; curs_id: string | null; num: number; nom: string; estat: 'actiu' | 'baixa'; sense_acces: boolean; data_inici: string | null; data_baixa: string | null }
type Resum = { pct_assistencia: number; saldo_minuts: number; dies_lectius: number; dies_assistits: number }
type Creat = { id: string; num: number; nom: string; pin: string }
type Rebutjat = { linia: number; nom: string; motiu: string }
type Resultat = { creats: Creat[]; rebutjats: Rebutjat[]; cursNom: string }
type Duplicat = { nom: string; repetit_llista: boolean; existents: { id: string; num: number; nom: string; curs: string | null; estat: string }[] }
type FormEd = { id: string; nom: string; nomOriginal: string; curs: string; cursOriginal: string; ini: string; estat: 'actiu' | 'baixa'; baixa: string; senseAcces: boolean }

const COLS = 'id,curs_id,num,nom,estat,sense_acces,data_inici,data_baixa'
const dataHora = (iso: string) => new Intl.DateTimeFormat('ca-ES', { timeZone: 'Europe/Madrid', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))

// F2 · Alumnes: viuen independentment del curs. El selector de dalt filtra i serveix d'assignació per defecte.
export default function Alumnes() {
  const { cursos, carregat } = useCursos()
  const { esAdmin } = useAuth()
  const avisa = useToast()
  const t = ca.alumnes
  const [elimina, setElimina] = useState<Alumne | null>(null)
  const [eliminant, setEliminant] = useState(false)
  // Per defecte segueix el curs actiu de la consola; també es pot veure «Tots els cursos» o «Sense curs»
  const { filtre: filtreCurs, setFiltre: setFiltreCurs, nom: nomFiltre } = useFiltreCurs('alumnes', true)
  const [llista, setLlista] = useState<Alumne[] | null>(null)
  const [resums, setResums] = useState<Record<string, Resum>>({})
  const [error, setError] = useState('')
  const [filtre, setFiltre] = useEstat('alumnes.filtre', 'actius')
  const [alta, setAlta] = useState<'llista' | 'un' | null>(null)
  const [resultat, setResultat] = useState<Resultat | null>(null)
  const [edit, setEdit] = useState<FormEd | null>(null)
  const [pinPer, setPinPer] = useState<Alumne | null>(null)

  const nomCurs = useMemo(() => Object.fromEntries(cursos.map((c) => [c.id, c.nom])), [cursos])

  const carrega = useCallback(async () => {
    let q = supabase.from('alumnes').select(COLS).order('nom')
    if (filtreCurs === CAP) q = q.is('curs_id', null)
    else if (filtreCurs !== TOTS) q = q.eq('curs_id', filtreCurs)
    const r = await q
    if (r.error) return setError(r.error.message)
    setError('')
    setLlista(r.data as Alumne[])
    // Totals només d'un curs concret; són un afegit: si fallen, la llista es mostra igualment
    if (filtreCurs === TOTS || filtreCurs === CAP) return setResums({})
    try {
      const rows = await rpcFormador<{ alumne_id: string; totals: Resum }[]>('f_resum_curs', { p_curs: filtreCurs })
      setResums(Object.fromEntries(rows.map((x) => [x.alumne_id, x.totals])))
    } catch {
      setResums({})
    }
  }, [filtreCurs])

  useEffect(() => {
    setLlista(null)
    void carrega()
  }, [carrega])

  const visibles = useMemo(() => {
    return (llista ?? []).filter((a) => filtre === 'tots' || (filtre === 'actius' ? a.estat === 'actiu' : a.estat === 'baixa'))
  }, [llista, filtre])

  if (!carregat) return <Spinner etiqueta={ca.comu.carregant} />
  if (error) return <ErrorState titol={t.errorCarrega} detall={error} onReintenta={() => void carrega()} />

  const cursInicialAlta = filtreCurs === TOTS || filtreCurs === CAP ? '' : filtreCurs
  const obreEdicio = (a: Alumne, estat?: 'actiu' | 'baixa') =>
    setEdit({
      id: a.id, nom: a.nom, nomOriginal: a.nom, curs: a.curs_id ?? '', cursOriginal: a.curs_id ?? '', ini: a.data_inici ?? '',
      estat: estat ?? a.estat, baixa: a.data_baixa ?? (estat === 'baixa' ? avuiIso() : ''), senseAcces: a.sense_acces,
    })

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t.titol}</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="secundari" onClick={() => setAlta('llista')}>{t.importa}</Button>
          <Button onClick={() => setAlta('un')}>{t.nou}</Button>
        </div>
      </div>

      <FranjaCurs nom={nomFiltre} camps={[{ etiqueta: ca.formador.guia.resumAlumnesTotal, valor: <span className="hora">{visibles.length}</span> }]} />

      <div className="flex flex-wrap items-end gap-3">
        <Select etiqueta={t.filtreCurs} value={filtreCurs} onChange={(e) => setFiltreCurs(e.target.value)} className="w-full sm:w-72">
          <option value={TOTS}>{t.totsCursos}</option>
          {cursos.map((c) => <option key={c.id} value={c.id}>{c.nom}{c.actiu ? '' : ' (inactiu)'}</option>)}
          <option value={CAP}>{t.senseCurs}</option>
        </Select>
        <div className="overflow-x-auto" aria-label={t.filtre}>
          <Tabs
            pestanyes={[{ id: 'actius', etiqueta: t.actius }, { id: 'baixes', etiqueta: t.baixes }, { id: 'tots', etiqueta: t.tots }]}
            actiu={filtre}
            onCanvi={setFiltre}
          />
        </div>
      </div>

      {!llista ? (
        <Spinner etiqueta={ca.comu.carregant} />
      ) : llista.length === 0 ? (
        <Empty titol={t.buit} text={t.buitText} accio={<Button onClick={() => setAlta('llista')}>{t.importa}</Button>} />
      ) : visibles.length === 0 ? (
        <Empty titol={t.sensePerFiltre} />
      ) : (
        <>
          <DataTable
            files={visibles}
            id={(a) => a.id}
            columnes={[
              { clau: 'num', titol: t.colNum, valor: (a) => a.num, cel: (a) => <span className="hora">#{a.num}</span> },
              {
                clau: 'nom', titol: t.colNom, valor: (a) => a.nom,
                cel: (a) => (
                  <span className="inline-flex flex-wrap items-center gap-2">
                    <Link to={`/formador/alumnes/${a.id}`} className="font-semibold text-enllac underline">{a.nom}</Link>
                    {a.curs_id && !a.data_inici ? <Badge to="av">{t.sensInici}</Badge> : null}
                  </span>
                ),
              },
              { clau: 'curs', titol: t.colCurs, valor: (a) => (a.curs_id ? nomCurs[a.curs_id] ?? '' : t.senseCurs), cel: (a) => (a.curs_id ? nomCurs[a.curs_id] ?? '—' : <Badge to="ne">{t.senseCurs}</Badge>) },
              {
                clau: 'estat', titol: t.colEstat, valor: (a) => (a.estat === 'actiu' ? t.actiu : t.baixa),
                cel: (a) => (
                  <span className="inline-flex flex-wrap gap-1">
                    <Badge to={a.estat === 'actiu' ? 'ok' : 'ne'}>{a.estat === 'actiu' ? t.actiu : t.baixa}</Badge>
                    {a.estat === 'baixa' && a.sense_acces ? <Badge to="er">{t.senseAcces}</Badge> : null}
                  </span>
                ),
              },
              { clau: 'assist', titol: t.colAssist, valor: (a) => (resums[a.id] && resums[a.id].dies_lectius > 0 ? `${resums[a.id].pct_assistencia} %` : ''), ordre: (a) => (resums[a.id] && resums[a.id].dies_lectius > 0 ? resums[a.id].pct_assistencia : null), cel: (a) => (resums[a.id] && resums[a.id].dies_lectius > 0 ? <span title={`${resums[a.id].dies_assistits}/${resums[a.id].dies_lectius}`}>{resums[a.id].pct_assistencia} %</span> : '—') },
              { clau: 'saldo', titol: t.colSaldo, valor: (a) => (resums[a.id] ? saldo(resums[a.id].saldo_minuts) : ''), ordre: (a) => (resums[a.id] ? resums[a.id].saldo_minuts : null), cel: (a) => (resums[a.id] ? <span className="hora">{saldo(resums[a.id].saldo_minuts)}</span> : '—') },
              {
                clau: 'accions', titol: t.colAccions, dreta: true,
                cel: (a) => (
                  <span className="inline-grid grid-cols-[4.5rem_3.5rem_7.5rem_5.5rem] justify-end gap-1.5">
                    <Button mida="petit" variant="secundari" onClick={() => obreEdicio(a)}>{t.edita}</Button>
                    <Button mida="petit" variant="secundari" onClick={() => setPinPer(a)}>{t.pin}</Button>
                    <Button mida="petit" variant="secundari" onClick={() => obreEdicio(a, a.estat === 'actiu' ? 'baixa' : 'actiu')}>{a.estat === 'actiu' ? t.donaBaixa : t.reactiva}</Button>
                    <Button
                      mida="petit" variant="perill"
                      disabled={!esAdmin || a.estat !== 'baixa'}
                      title={!esAdmin ? t.eliminaNomesAdmin : a.estat !== 'baixa' ? t.eliminaNomesBaixa : undefined}
                      onClick={() => setElimina(a)}
                    >{t.elimina}</Button>
                  </span>
                ),
              },
            ]}
          />
          {filtreCurs === TOTS || filtreCurs === CAP ? <p className="text-[13px] text-text2">{t.resumNomesCurs}</p> : null}
        </>
      )}

      <Modal obert={alta !== null} titol={alta === 'un' ? t.altaTitol : t.impTitol} onTanca={() => setAlta(null)}>
        {alta ? (
          <FormAlta
            mode={alta}
            cursos={cursos}
            cursInicial={cursInicialAlta}
            onTanca={() => setAlta(null)}
            onFet={(r, cursNom) => {
              setAlta(null)
              setResultat({ ...r, cursNom })
              void carrega()
            }}
          />
        ) : null}
      </Modal>

      <Modal obert={edit !== null} titol={t.edTitol} onTanca={() => setEdit(null)}>
        {edit ? (
          <FormEdicio
            f={edit}
            cursos={cursos}
            onTanca={() => setEdit(null)}
            onFet={() => {
              setEdit(null)
              avisa('ok', t.edDesat)
              void carrega()
            }}
          />
        ) : null}
      </Modal>

      <Confirma
        obert={elimina !== null}
        titol={t.elimTitol}
        text={elimina ? t.elimText(elimina.nom, elimina.num) : ''}
        si={t.elimSi}
        carregant={eliminant}
        onNo={() => setElimina(null)}
        onSi={async () => {
          if (!elimina) return
          setEliminant(true)
          try {
            const r = await rpcFormador<{ nom: string; fitxatges: number }>('f_alumne_esborrar', { p_id: elimina.id })
            avisa('ok', t.elimFet(r.nom, r.fitxatges))
            setElimina(null)
            void carrega()
          } catch (e) {
            avisa('er', missatge(e, ca.comu.errorGeneric))
            setElimina(null)
          }
          setEliminant(false)
        }}
      />

      <Modal obert={pinPer !== null} titol={pinPer ? t.pinTitol(pinPer.nom) : ''} onTanca={() => setPinPer(null)}>
        {pinPer ? <GestioPin a={pinPer} onTanca={() => setPinPer(null)} /> : null}
      </Modal>

      <Modal obert={resultat !== null} titol={t.resTitol} onTanca={() => setResultat(null)}>
        {resultat ? <Resultats r={resultat} onTanca={() => setResultat(null)} /> : null}
      </Modal>

      {/* Full imprimible: viu fora del modal perquè només es vegi aquesta zona en imprimir */}
      {resultat && resultat.creats.length > 0 ? (
        <div className="zona-impressio llista" aria-hidden="true">
          <h1 className="text-2xl font-bold">{t.resCapitol(resultat.cursNom || t.resSenseCurs, dataCurta(avuiIso()))}</h1>
          <p>{t.resNota}</p>
          <table>
            <thead><tr><th>{t.resNum}</th><th>{t.resNom}</th><th>{t.resPin}</th></tr></thead>
            <tbody>
              {resultat.creats.map((c) => <tr key={c.id}><td>{c.num}</td><td>{c.nom}</td><td className="pin">{c.pin}</td></tr>)}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  )
}

/** Avís de possibles duplicats: informa del número, el curs i l'estat de cada coincidència. Mai bloqueja. */
function AvisDuplicats({ dups, editant }: { dups: Duplicat[]; editant?: boolean }) {
  const t = ca.alumnes
  return (
    <div role="alert" className="grid gap-2 rounded-xl border border-av-vora bg-av-bg p-3 text-av-fg">
      <p className="font-bold">{t.dupTitol}</p>
      <p>{editant ? t.dupTextEd : t.dupText}</p>
      <ul className="grid gap-2">
        {dups.map((d) => (
          <li key={d.nom} className="rounded-lg border border-av-vora p-2">
            <span className="font-semibold">{d.nom}</span>
            {d.repetit_llista ? <span className="block text-[13px]">{t.dupLlista}</span> : null}
            {d.existents.map((x) => (
              <span key={x.id} className="block text-[13px]">
                <span className="hora">#{x.num}</span> · {x.curs ?? t.dupSenseCurs} · {x.estat === 'actiu' ? t.actiu : t.baixa}
              </span>
            ))}
          </li>
        ))}
      </ul>
    </div>
  )
}

function SelectCurs({ etiqueta, valor, cursos, onCanvi, ajuda }: { etiqueta: string; valor: string; cursos: Curs[]; onCanvi: (v: string) => void; ajuda?: string }) {
  return (
    <div className="min-w-0">
      <Select etiqueta={etiqueta} value={valor} onChange={(e) => onCanvi(e.target.value)}>
        <option value="">{ca.alumnes.impSenseCurs}</option>
        {cursos.map((c) => <option key={c.id} value={c.id}>{c.nom}{c.actiu ? '' : ' (inactiu)'}</option>)}
      </Select>
      {ajuda ? <p className="mt-1 text-[13px] text-text2">{ajuda}</p> : null}
    </div>
  )
}

function FormAlta({ mode, cursos, cursInicial, onTanca, onFet }: {
  mode: 'llista' | 'un'; cursos: Curs[]; cursInicial: string; onTanca: () => void; onFet: (r: { creats: Creat[]; rebutjats: Rebutjat[] }, cursNom: string) => void
}) {
  const t = ca.alumnes
  const [text, setText] = useState('')
  const [cursSel, setCursSel] = useState(cursInicial)
  const [ini, setIni] = useState('')
  const iniTocat = useRef(false)
  const [proposta, setProposta] = useState<'' | 'si' | 'no'>('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [desant, setDesant] = useState(false)
  const [dups, setDups] = useState<Duplicat[] | null>(null)

  // La data d'inici es proposa sola: primer dia lectiu del curs (o d'avui si el curs ja ha començat)
  useEffect(() => {
    let cancelat = false
    if (!cursSel) {
      setProposta('')
      return
    }
    rpcFormador<string | null>('f_primer_dia_lectiu', { p_curs: cursSel })
      .then((d) => {
        if (cancelat) return
        setProposta(d ? 'si' : 'no')
        if (d && !iniTocat.current) setIni(d)
      })
      .catch(() => { if (!cancelat) setProposta('no') })
    return () => { cancelat = true }
  }, [cursSel])

  const envia = async (forcar: boolean) => {
    const e: Record<string, string> = {}
    const noms = mode === 'un' ? text.replace(/\s+/g, ' ').trim() : text.trim()
    if (!noms) e.text = t.impNomFalta
    if (cursSel && !ini) e.ini = t.impIniciFalta
    setErrors(e)
    if (Object.keys(e).length) return
    setDesant(true)
    try {
      if (!forcar) {
        const d = await rpcFormador<Duplicat[]>('f_alumnes_duplicats', { p_text: noms })
        if (d.length > 0) {
          setDups(d)
          setDesant(false)
          return
        }
      }
      const r = await rpcFormador<{ creats: Creat[]; rebutjats: Rebutjat[] }>('f_alumnes_importar', { p_curs: cursSel || null, p_text: noms, p_data_inici: cursSel ? ini : null })
      onFet(r, cursos.find((c) => c.id === cursSel)?.nom ?? '')
      return
    } catch (er) {
      setErrors({ general: missatge(er, ca.comu.errorGeneric) })
    }
    setDesant(false)
  }

  if (dups) {
    return (
      <div className="grid gap-4">
        <AvisDuplicats dups={dups} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secundari" onClick={() => setDups(null)}>{t.dupEnrere}</Button>
          <Button carregant={desant} onClick={() => void envia(true)}>{t.dupCrea}</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="grid gap-4">
      {errors.general ? <p role="alert" className="rounded-xl border border-er-vora bg-er-bg p-3 font-semibold text-er-fg">{errors.general}</p> : null}
      <p className="text-text2">{mode === 'llista' ? t.impText : t.impCursAjuda}</p>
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
          {errors.text ? <p className="mt-1 text-[13px] font-semibold text-er-fg">{errors.text}</p> : null}
        </div>
      ) : (
        <Field etiqueta={t.impNom} value={text} maxLength={120} error={errors.text} onChange={(e) => setText(e.target.value)} />
      )}
      <SelectCurs etiqueta={t.impCurs} valor={cursSel} cursos={cursos} onCanvi={(v) => { iniTocat.current = false; setIni(''); setCursSel(v) }} ajuda={mode === 'llista' ? t.impCursAjuda : undefined} />
      {cursSel ? (
        <CampData
          etiqueta={t.impInici}
          valor={ini}
          ajuda={proposta === 'si' && !iniTocat.current ? t.impIniciProposta : proposta === 'no' ? t.impIniciSenseCal : t.impIniciAjuda}
          error={errors.ini}
          onCanvi={(v) => { iniTocat.current = true; setIni(v) }}
        />
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secundari" onClick={onTanca}>{ca.comu.cancela}</Button>
        <Button carregant={desant} onClick={() => void envia(false)}>{t.impEnvia}</Button>
      </div>
    </div>
  )
}

function FormEdicio({ f, cursos, onTanca, onFet }: { f: FormEd; cursos: Curs[]; onTanca: () => void; onFet: () => void }) {
  const t = ca.alumnes
  const [form, setForm] = useState(f)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [desant, setDesant] = useState(false)
  const [dups, setDups] = useState<Duplicat[] | null>(null)

  const canviaCurs = async (v: string) => {
    setForm((x) => ({ ...x, curs: v }))
    // En assignar un curs a un alumne sense data d'inici, es proposa el primer dia lectiu
    if (v && !form.ini) {
      try {
        const d = await rpcFormador<string | null>('f_primer_dia_lectiu', { p_curs: v })
        if (d) setForm((x) => (x.curs === v && !x.ini ? { ...x, ini: d } : x))
      } catch { /* només és una proposta */ }
    }
  }

  const desa = async (forcar: boolean) => {
    const e: Record<string, string> = {}
    if (form.nom.trim().length < 2) e.nom = t.edNomFalta
    if (form.curs && !form.ini) e.ini = t.impIniciFalta
    if (form.estat === 'baixa') {
      if (!form.baixa) e.baixa = t.edBaixaFalta
      else if (form.ini && form.baixa < form.ini) e.baixa = t.edOrdre
    }
    setErrors(e)
    if (Object.keys(e).length) return
    setDesant(true)
    try {
      if (!forcar && form.nom.trim() !== form.nomOriginal) {
        const d = await rpcFormador<Duplicat[]>('f_alumnes_duplicats', { p_text: form.nom.trim(), p_excloure: form.id })
        if (d.length > 0) {
          setDups(d)
          setDesant(false)
          return
        }
      }
      await rpcFormador('f_alumne_desar', {
        p_id: form.id, p_nom: form.nom.trim(), p_curs: form.curs || null, p_data_inici: form.curs ? form.ini : (form.ini || null),
        p_data_baixa: form.estat === 'baixa' ? form.baixa : null, p_estat: form.estat,
        p_sense_acces: form.estat === 'baixa' && form.senseAcces,
      })
      onFet()
      return
    } catch (er) {
      setErrors({ general: missatge(er, ca.comu.errorGeneric) })
    }
    setDesant(false)
  }

  if (dups) {
    return (
      <div className="grid gap-4">
        <AvisDuplicats dups={dups} editant />
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secundari" onClick={() => setDups(null)}>{t.dupEnrere}</Button>
          <Button carregant={desant} onClick={() => void desa(true)}>{t.dupDesa}</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="grid gap-4">
      {errors.general ? <p role="alert" className="rounded-xl border border-er-vora bg-er-bg p-3 font-semibold text-er-fg">{errors.general}</p> : null}
      <Field etiqueta={t.edNom} value={form.nom} maxLength={120} error={errors.nom} onChange={(e) => setForm({ ...form, nom: e.target.value })} />
      <SelectCurs etiqueta={t.edCurs} valor={form.curs} cursos={cursos} onCanvi={(v) => void canviaCurs(v)} ajuda={form.cursOriginal && form.curs !== form.cursOriginal ? t.edCursAvis : undefined} />
      {form.curs ? <CampData etiqueta={t.edInici} valor={form.ini} error={errors.ini} onCanvi={(v) => setForm({ ...form, ini: v })} /> : null}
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
          <label className="flex min-h-11 items-start gap-3">
            <input type="checkbox" className="mt-1 h-5 w-5 accent-primari" checked={form.senseAcces} onChange={(e) => setForm({ ...form, senseAcces: e.target.checked })} />
            <span>
              <span className="block text-[15px] font-semibold">{t.edSenseAcces}</span>
              <span className="block text-[13px] text-text2">{t.edSenseAccesAjuda}</span>
            </span>
          </label>
          <p className="text-[13px] text-text2">{t.edBaixaAvis}</p>
        </>
      ) : f.estat === 'baixa' ? (
        <p className="text-[13px] text-text2">{t.edReactiva}</p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secundari" onClick={onTanca}>{ca.comu.cancela}</Button>
        <Button carregant={desant} onClick={() => void desa(false)}>{ca.comu.desa}</Button>
      </div>
    </div>
  )
}

/** Veure el PIN actual, generar-ne un d'aleatori o assignar-ne un a mà. Cada consulta queda a l'auditoria. */
function GestioPin({ a, onTanca }: { a: Alumne; onTanca: () => void }) {
  const t = ca.alumnes
  const avisa = useToast()
  const [dades, setDades] = useState<{ pin: string | null; canviat_el: string } | null>(null)
  const [error, setError] = useState('')
  const [segur, setSegur] = useState(false)
  const [manual, setManual] = useState('')
  const [errMan, setErrMan] = useState('')
  const [treballant, setTreballant] = useState(false)

  useEffect(() => {
    let cancelat = false
    rpcFormador<{ pin: string | null; canviat_el: string }>('f_alumne_pin_veure', { p_id: a.id })
      .then((r) => { if (!cancelat) setDades(r) })
      .catch((e: Error) => { if (!cancelat) setError(missatge(e, ca.comu.errorGeneric)) })
    return () => { cancelat = true }
  }, [a.id])

  const copia = async () => {
    if (!dades?.pin) return
    try {
      await navigator.clipboard.writeText(dades.pin)
      avisa('ok', t.resCopiat)
    } catch {
      avisa('er', ca.comu.errorGeneric)
    }
  }
  const genera = async () => {
    setTreballant(true)
    try {
      const pin = await rpcFormador<string>('f_alumne_pin_reset', { p_id: a.id })
      setDades({ pin, canviat_el: new Date().toISOString() })
      setSegur(false)
      avisa('ok', t.pinDesat)
    } catch (e) {
      avisa('er', missatge(e, ca.comu.errorGeneric))
    }
    setTreballant(false)
  }
  const assigna = async () => {
    if (!/^\d{4}$/.test(manual)) return setErrMan(t.pinManualFalta)
    setErrMan('')
    setTreballant(true)
    try {
      await rpcFormador('f_alumne_pin_assignar', { p_id: a.id, p_pin: manual })
      setDades({ pin: manual, canviat_el: new Date().toISOString() })
      setManual('')
      avisa('ok', t.pinDesat)
    } catch (e) {
      setErrMan(missatge(e, ca.comu.errorGeneric))
    }
    setTreballant(false)
  }

  if (error) return <p role="alert" className="rounded-xl border border-er-vora bg-er-bg p-3 font-semibold text-er-fg">{error}</p>
  if (!dades) return <Spinner etiqueta={t.pinCarregant} />

  return (
    <div className="grid gap-5">
      <div className="rounded-xl border border-vora bg-targeta p-4 text-center">
        <p className="text-[13px] font-semibold text-text2">{t.pinActual} · <span className="hora">#{a.num}</span></p>
        {dades.pin ? (
          <p className="hora my-1 text-4xl font-bold tracking-[0.3em]">{dades.pin}</p>
        ) : (
          <p className="my-2 text-text2">{t.pinNoDisp}</p>
        )}
        <p className="text-[13px] text-text2">{t.pinCanviat(dataHora(dades.canviat_el))}</p>
        {dades.pin ? <div className="mt-2"><Button variant="secundari" onClick={() => void copia()}>{t.pinCopia}</Button></div> : null}
      </div>

      <div className="grid gap-2">
        {segur ? (
          <>
            <p className="rounded-xl border border-av-vora bg-av-bg p-3 text-av-fg">{t.pinGeneraAvis}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="perill" carregant={treballant} onClick={() => void genera()}>{t.pinGeneraSegur}</Button>
              <Button variant="secundari" onClick={() => setSegur(false)}>{ca.comu.cancela}</Button>
            </div>
          </>
        ) : (
          <div><Button variant="secundari" onClick={() => setSegur(true)}>{t.pinGenera}</Button></div>
        )}
      </div>

      <div className="grid gap-2">
        <Field
          etiqueta={t.pinManual}
          ajuda={t.pinManualAjuda}
          inputMode="numeric"
          maxLength={4}
          value={manual}
          error={errMan}
          onChange={(e) => setManual(e.target.value.replace(/\D/g, ''))}
        />
        <div><Button carregant={treballant} onClick={() => void assigna()}>{t.pinAssigna}</Button></div>
      </div>

      <div className="flex justify-end"><Button variant="secundari" onClick={onTanca}>{ca.comu.tanca}</Button></div>
    </div>
  )
}

function Resultats({ r, onTanca }: { r: Resultat; onTanca: () => void }) {
  const t = ca.alumnes
  const avisa = useToast()
  const copia = async () => {
    try {
      await navigator.clipboard.writeText(r.creats.map((c) => `${c.num}\t${c.nom}\t${c.pin}`).join('\n'))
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
                <span><span className="hora text-text2">#{c.num}</span> {c.nom}</span>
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
        <Button onClick={onTanca}>{t.resTanca}</Button>
      </div>
    </div>
  )
}
