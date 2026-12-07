import { useEffect, useState } from 'react'
import { ca } from '../i18n/ca'
import { rpcFormador } from '../lib/api'
import { avuiIso } from '../lib/dates'
import { Button, CampData, Field, Modal, Select, Spinner, useToast } from '../ui'
import { missatge } from './calTipus'
import { useAuth } from './Auth'
import { Confirma } from './Confirma'
import { useCursos, type Curs } from './Cursos'

export type Alumne = { id: string; curs_id: string | null; num: number; nom: string; estat: 'actiu' | 'baixa'; sense_acces: boolean; data_inici: string | null; data_baixa: string | null }
export type Duplicat = { nom: string; repetit_llista: boolean; existents: { id: string; num: number; nom: string; curs: string | null; estat: string }[] }
export type FormEd = { id: string; nom: string; nomOriginal: string; curs: string; cursOriginal: string; ini: string; estat: 'actiu' | 'baixa'; baixa: string; senseAcces: boolean }

export const COLS_ALUMNE = 'id,curs_id,num,nom,estat,sense_acces,data_inici,data_baixa'
export const dataHora = (iso: string) => new Intl.DateTimeFormat('ca-ES', { timeZone: 'Europe/Madrid', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))

/**
 * Accions sobre un alumne (DEC-133): edita, PIN, dona de baixa / reactiva i elimina.
 * Viuen dins la fitxa; la taula només mostra icones d'estat.
 */
export function AccionsAlumne({ a, onCanvi, onEliminat }: { a: Alumne; onCanvi: () => void; onEliminat: () => void }) {
  const { cursos } = useCursos()
  const { esAdmin } = useAuth()
  const avisa = useToast()
  const t = ca.alumnes
  const [edit, setEdit] = useState<FormEd | null>(null)
  const [pin, setPin] = useState(false)
  const [elimina, setElimina] = useState(false)
  const [eliminant, setEliminant] = useState(false)

  const obreEdicio = (estat?: 'actiu' | 'baixa') =>
    setEdit({
      id: a.id, nom: a.nom, nomOriginal: a.nom, curs: a.curs_id ?? '', cursOriginal: a.curs_id ?? '', ini: a.data_inici ?? '',
      estat: estat ?? a.estat, baixa: a.data_baixa ?? (estat === 'baixa' ? avuiIso() : ''), senseAcces: a.sense_acces,
    })

  return (
    <>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t.colAccions}>
        <Button mida="petit" variant="secundari" onClick={() => obreEdicio()}>{t.edita}</Button>
        <Button mida="petit" variant="secundari" onClick={() => setPin(true)}>{t.pin}</Button>
        <Button mida="petit" variant="secundari" onClick={() => obreEdicio(a.estat === 'actiu' ? 'baixa' : 'actiu')}>{a.estat === 'actiu' ? t.donaBaixa : t.reactiva}</Button>
        <Button
          mida="petit" variant="perill"
          disabled={!esAdmin || a.estat !== 'baixa'}
          title={!esAdmin ? t.eliminaNomesAdmin : a.estat !== 'baixa' ? t.eliminaNomesBaixa : undefined}
          onClick={() => setElimina(true)}
        >{t.elimina}</Button>
      </div>

      <Modal obert={edit !== null} titol={t.edTitol} onTanca={() => setEdit(null)}>
        {edit ? (
          <FormEdicio
            f={edit}
            cursos={cursos}
            onTanca={() => setEdit(null)}
            onFet={() => { setEdit(null); avisa('ok', t.edDesat); onCanvi() }}
          />
        ) : null}
      </Modal>

      <Modal obert={pin} titol={t.pinTitol(a.nom)} onTanca={() => setPin(false)}>
        {pin ? <GestioPin a={a} onTanca={() => setPin(false)} /> : null}
      </Modal>

      <Confirma
        obert={elimina}
        titol={t.elimTitol}
        text={t.elimText(a.nom, a.num)}
        si={t.elimSi}
        carregant={eliminant}
        onNo={() => setElimina(false)}
        onSi={async () => {
          setEliminant(true)
          try {
            const r = await rpcFormador<{ nom: string; fitxatges: number }>('f_alumne_esborrar', { p_id: a.id })
            avisa('ok', t.elimFet(r.nom, r.fitxatges))
            setElimina(false)
            onEliminat()
          } catch (e) {
            avisa('er', missatge(e, ca.comu.errorGeneric))
            setElimina(false)
          }
          setEliminant(false)
        }}
      />
    </>
  )
}

/** Avís de possibles duplicats: informa del número, el curs i l'estat de cada coincidència. Mai bloqueja. */
export function AvisDuplicats({ dups, editant }: { dups: Duplicat[]; editant?: boolean }) {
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

export function SelectCurs({ etiqueta, valor, cursos, onCanvi, ajuda }: { etiqueta: string; valor: string; cursos: Curs[]; onCanvi: (v: string) => void; ajuda?: string }) {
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


export function FormEdicio({ f, cursos, onTanca, onFet }: { f: FormEd; cursos: Curs[]; onTanca: () => void; onFet: () => void }) {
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
export function GestioPin({ a, onTanca }: { a: Alumne; onTanca: () => void }) {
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

