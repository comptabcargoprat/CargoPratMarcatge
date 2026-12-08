import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ca } from '../i18n/ca'
import { rpcFormador } from '../lib/api'
import { hhmm } from '../lib/dates'
import { supabase } from '../lib/supabase'
import { Badge, Button, CampHora, DataTable, Empty, ErrorState, Field, Modal, Spinner, useToast } from '../ui'
import { useAuth } from './Auth'
import { useCursos, type Curs } from './Cursos'

const minuts = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
const aHora = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

type Form = { id: string | null; nom: string; any: string; ini: string; fi: string; actiu: boolean }

// F8 · Cursos (només admin)
export default function GestioCursos() {
  const { esAdmin } = useAuth()
  const { cursos, carregat, error, recarrega, setCursId } = useCursos()
  const navega = useNavigate()
  const avisa = useToast()
  const t = ca.cursos
  const [form, setForm] = useState<Form | null>(null)
  const [fiManual, setFiManual] = useState(false)
  const [desant, setDesant] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [hores, setHores] = useState(6)

  useEffect(() => {
    void supabase.from('config').select('hores_dia_per_defecte').eq('id', 1).single().then(({ data }) => {
      const n = Number((data as { hores_dia_per_defecte?: number } | null)?.hores_dia_per_defecte)
      if (Number.isFinite(n) && n > 0) setHores(n)
    })
  }, [])

  if (!esAdmin) return <p className="rounded-xl border border-in-vora bg-in-bg p-3 font-semibold text-in-fg">{t.nomesAdmin}</p>
  if (error) return <ErrorState titol={t.errorCarrega} detall={error} onReintenta={() => void recarrega()} />
  if (!carregat) return <Spinner etiqueta={ca.comu.carregant} />

  const obre = (c?: Curs) => {
    setErrors({})
    setFiManual(!!c)
    setForm(c
      ? { id: c.id, nom: c.nom, any: c.any_academic, ini: hhmm(c.hora_inici), fi: hhmm(c.hora_fi), actiu: c.actiu }
      : { id: null, nom: '', any: '', ini: '08:00', fi: aHora(Math.min(8 * 60 + Math.round(hores * 60), 23 * 60 + 55)), actiu: true })
  }

  const canviaInici = (v: string) => {
    if (!form) return
    if (!v || fiManual) return setForm({ ...form, ini: v })
    setForm({ ...form, ini: v, fi: aHora(Math.min(minuts(v) + Math.round(hores * 60), 23 * 60 + 55)) })
  }

  const desa = async () => {
    if (!form) return
    const e: Record<string, string> = {}
    if (!form.nom.trim()) e.nom = t.nomFalta
    if (!form.any.trim()) e.any = t.anyFalta
    if (!form.ini || !form.fi || minuts(form.fi) <= minuts(form.ini)) e.hora = t.horaInvalida
    setErrors(e)
    if (Object.keys(e).length) return
    setDesant(true)
    try {
      const id = await rpcFormador<string>('f_curs_desar', {
        p_id: form.id, p_nom: form.nom.trim(), p_any: form.any.trim(), p_hora_inici: form.ini, p_hora_fi: form.fi, p_actiu: form.actiu,
      })
      await recarrega()
      if (!form.id) setCursId(id)
      avisa('ok', form.id ? t.desat : t.creat)
      setForm(null)
    } catch (er) {
      const m = (er as Error).message
      if (/cursos_nom_key|duplicate key/i.test(m)) setErrors({ nom: t.nomRepetit })
      else avisa('er', m)
    }
    setDesant(false)
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t.titol}</h1>
        <Button onClick={() => obre()}>{t.nou}</Button>
      </div>

      {cursos.length === 0 ? (
        <Empty titol={t.buit} text={t.buitText} accio={<Button onClick={() => obre()}>{t.nou}</Button>} />
      ) : (
        <DataTable imprimible={{ titol: ca.impressio.titols.cursos }}
          files={cursos}
          id={(c) => c.id}
          columnes={[
            { clau: 'nom', titol: t.colNom, valor: (c) => c.nom, cel: (c) => <span className="font-semibold">{c.nom}</span> },
            { clau: 'any', titol: t.colAny, valor: (c) => c.any_academic, cel: (c) => c.any_academic },
            { clau: 'horari', titol: t.colHorari, valor: (c) => `${hhmm(c.hora_inici)}–${hhmm(c.hora_fi)}`, cel: (c) => <span className="hora">{hhmm(c.hora_inici)}–{hhmm(c.hora_fi)}</span> },
            { clau: 'estat', titol: t.colEstat, valor: (c) => (c.actiu ? t.estatActiu : t.estatInactiu), cel: (c) => <Badge to={c.actiu ? 'ok' : 'ne'}>{c.actiu ? t.estatActiu : t.estatInactiu}</Badge> },
            {
              clau: 'accions', titol: t.colAccions, dreta: true,
              cel: (c) => (
                <span className="inline-flex flex-wrap justify-end gap-2">
                  <Button variant="secundari" onClick={() => obre(c)}>{ca.comu.edita}</Button>
                  <Button variant="fantasma" onClick={() => { setCursId(c.id); navega('/formador/calendari') }}>{t.calendari}</Button>
                </span>
              ),
            },
          ]}
        />
      )}

      <Modal obert={form !== null} titol={form?.id ? t.formEdita : t.formNou} onTanca={() => setForm(null)}>
        {form ? (
          <div className="grid gap-4">
            <Field etiqueta={t.nom} value={form.nom} maxLength={80} error={errors.nom} onChange={(e) => setForm({ ...form, nom: e.target.value })} />
            <Field etiqueta={t.any} ajuda={t.anyAjuda} value={form.any} maxLength={20} error={errors.any} onChange={(e) => setForm({ ...form, any: e.target.value })} />
            <div className="grid gap-4 sm:grid-cols-2">
              <CampHora etiqueta={t.horaInici} valor={form.ini} onCanvi={canviaInici} />
              <CampHora etiqueta={t.horaFi} valor={form.fi} error={errors.hora} onCanvi={(v) => { setFiManual(true); setForm({ ...form, fi: v }) }} />
            </div>
            {!form.id ? <p className="-mt-2 text-[13px] text-text2">{t.horariAjuda(hores)}</p> : null}
            <label className="flex min-h-11 items-start gap-3">
              <input type="checkbox" className="mt-1 h-5 w-5 accent-primari" checked={form.actiu} onChange={(e) => setForm({ ...form, actiu: e.target.checked })} />
              <span>
                <span className="block text-[15px] font-semibold">{t.actiu}</span>
                <span className="block text-[13px] text-text2">{t.actiuAjuda}</span>
              </span>
            </label>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secundari" onClick={() => setForm(null)}>{ca.comu.cancela}</Button>
              <Button carregant={desant} onClick={() => void desa()}>{ca.comu.desa}</Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
