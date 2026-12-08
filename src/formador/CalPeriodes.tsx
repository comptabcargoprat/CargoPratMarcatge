import { useState } from 'react'
import { ca } from '../i18n/ca'
import { rpcFormador } from '../lib/api'
import { dataCurta, DIES_CURTS, hhmm, parteData } from '../lib/dates'
import { Button, CampData, CampHora, DataTable, Empty, Field, Modal, SelectorColor, useToast } from '../ui'
import { Confirma } from './Confirma'
import { missatge, type Color, type Periode } from './calTipus'
import type { Curs } from './Cursos'
import { EtiquetaColor } from '../ui/EtiquetaColor'

const minuts = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
type Form = { id: string | null; nom: string; ini: string; fi: string; dies: number[]; propi: boolean; hIni: string; hFi: string; color: Color | null; mostra: boolean }

export function CalPeriodes({ curs, periodes, onCanvi }: { curs: Curs; periodes: Periode[]; onCanvi: () => void }) {
  const t = ca.calendari
  const avisa = useToast()
  const [form, setForm] = useState<Form | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [desant, setDesant] = useState(false)
  const [esborra, setEsborra] = useState<Periode | null>(null)

  const nou = () => {
    // Primer període: proposa les dates de l'any acadèmic («2026-2027» → 01/09/2026–30/06/2027)
    const m = /^(\d{4})\D+(\d{4})$/.exec(curs.any_academic.trim())
    const prop = periodes.length === 0 && m ? { ini: `${m[1]}-09-01`, fi: `${m[2]}-06-30` } : { ini: '', fi: '' }
    setErrors({})
    setForm({ id: null, nom: '', ini: prop.ini, fi: prop.fi, dies: [1, 2, 3, 4, 5], propi: false, hIni: hhmm(curs.hora_inici), hFi: hhmm(curs.hora_fi), color: null, mostra: false })
  }
  const edita = (p: Periode) => {
    setErrors({})
    setForm({
      id: p.id, nom: p.nom, ini: p.data_inici, fi: p.data_fi, dies: [...p.dies_setmana].sort(), propi: !!p.hora_inici,
      hIni: hhmm(p.hora_inici) || hhmm(curs.hora_inici), hFi: hhmm(p.hora_fi) || hhmm(curs.hora_fi),
      color: p.color, mostra: p.mostra_nom,
    })
  }

  const desa = async () => {
    if (!form) return
    const e: Record<string, string> = {}
    if (!form.nom.trim()) e.nom = t.perNomFalta
    if (!form.ini || !form.fi) e.dates = t.perDates
    else if (form.fi < form.ini) e.dates = t.perDatesOrdre
    if (form.dies.length === 0) e.dies = t.perDiesFalta
    if (form.propi) {
      if (!form.hIni || !form.hFi) e.hora = t.perHoraFalta
      else if (minuts(form.hFi) <= minuts(form.hIni)) e.hora = t.perHoraOrdre
    }
    setErrors(e)
    if (Object.keys(e).length) return
    setDesant(true)
    try {
      await rpcFormador('f_periode_desar', {
        p_id: form.id, p_curs: curs.id, p_nom: form.nom.trim(), p_inici: form.ini, p_fi: form.fi, p_dies: [...form.dies].sort(),
        p_hora_inici: form.propi ? form.hIni : null, p_hora_fi: form.propi ? form.hFi : null,
        p_color: form.color, p_mostra_nom: form.mostra,
      })
      avisa('ok', t.perDesat)
      setForm(null)
      onCanvi()
    } catch (er) {
      // Solapament amb un altre període: el missatge ja ve en català del servidor
      setErrors({ general: missatge(er, ca.comu.errorGeneric) })
    }
    setDesant(false)
  }

  const confirmaEsborra = async () => {
    if (!esborra) return
    setDesant(true)
    try {
      await rpcFormador('f_periode_esborrar', { p_id: esborra.id })
      avisa('ok', t.perEsborrat)
      onCanvi()
    } catch (er) {
      avisa('er', missatge(er, ca.comu.errorGeneric))
    }
    setEsborra(null)
    setDesant(false)
  }

  const diesText = (p: Periode) => [...p.dies_setmana].sort().map((d) => DIES_CURTS[d - 1]).join(' ')
  const any0 = new Date().getFullYear()
  const anyMin = form?.ini ? Math.min(parteData(form.ini).a, any0 - 1) : any0 - 1

  return (
    <div className="grid gap-4">
      <div className="flex justify-end"><Button onClick={nou}>{t.nouPeriode}</Button></div>
      {periodes.length === 0 ? (
        <Empty titol={t.perBuit} text={t.perBuitText} accio={<Button onClick={nou}>{t.nouPeriode}</Button>} />
      ) : (
        <DataTable imprimible={{ titol: ca.impressio.titols.periodes }}
          files={periodes}
          id={(p) => p.id}
          columnes={[
            { clau: 'nom', titol: t.perColNom, valor: (p) => p.nom, cel: (p) => (p.color ? <EtiquetaColor color={p.color}>{p.nom}</EtiquetaColor> : <span className="font-semibold">{p.nom}</span>) },
            { clau: 'dates', titol: t.perColDates, valor: (p) => `${dataCurta(p.data_inici)} – ${dataCurta(p.data_fi)}`, ordre: (p) => p.data_inici, cel: (p) => `${dataCurta(p.data_inici)} – ${dataCurta(p.data_fi)}` },
            { clau: 'dies', titol: t.perColDies, valor: (p) => diesText(p), cel: (p) => <span className="hora">{diesText(p)}</span> },
            { clau: 'horari', titol: t.perColHorari, valor: (p) => (p.hora_inici ? `${hhmm(p.hora_inici)}–${hhmm(p.hora_fi)}` : t.perHorariBase), cel: (p) => (p.hora_inici ? <span className="hora">{hhmm(p.hora_inici)}–{hhmm(p.hora_fi)}</span> : t.perHorariBase) },
            {
              clau: 'accions', titol: '', dreta: true,
              cel: (p) => (
                <span className="inline-flex flex-wrap justify-end gap-2">
                  <Button variant="secundari" onClick={() => edita(p)}>{ca.comu.edita}</Button>
                  <Button variant="perill" onClick={() => setEsborra(p)}>{ca.comu.esborra}</Button>
                </span>
              ),
            },
          ]}
        />
      )}

      <Modal obert={form !== null} titol={form?.id ? t.editaPeriode : t.nouPeriode} onTanca={() => setForm(null)}>
        {form ? (
          <div className="grid gap-4">
            {errors.general ? <p role="alert" className="rounded-xl border border-er-vora bg-er-bg p-3 font-semibold text-er-fg">{errors.general}</p> : null}
            <Field etiqueta={t.perNom} ajuda={t.perNomAjuda} value={form.nom} maxLength={60} error={errors.nom} onChange={(e) => setForm({ ...form, nom: e.target.value })} />
            <CampData etiqueta={t.perInici} valor={form.ini} anyMin={anyMin} onCanvi={(v) => setForm({ ...form, ini: v })} />
            <CampData etiqueta={t.perFi} valor={form.fi} anyMin={anyMin} error={errors.dates} onCanvi={(v) => setForm({ ...form, fi: v })} />
            <fieldset>
              <legend className="mb-1 text-[15px] font-semibold">{t.perDies}</legend>
              <div className="flex flex-wrap gap-2">
                {ca.calendari.dies.map((nom, i) => {
                  const d = i + 1
                  const on = form.dies.includes(d)
                  return (
                    <label key={d} className={`flex min-h-11 min-w-12 cursor-pointer items-center justify-center rounded-xl border px-3 text-[15px] font-semibold ${on ? 'border-primari bg-primari text-white' : 'border-vora bg-fons text-text'}`}>
                      <input type="checkbox" className="sr-only" checked={on} onChange={(e) => setForm({ ...form, dies: e.target.checked ? [...form.dies, d] : form.dies.filter((x) => x !== d) })} />
                      <span aria-hidden="true">{DIES_CURTS[i]}</span>
                      <span className="sr-only">{nom}</span>
                    </label>
                  )
                })}
              </div>
              {errors.dies ? <p className="mt-1 text-[13px] font-semibold text-er-fg">{errors.dies}</p> : null}
            </fieldset>
            <label className="flex min-h-11 items-start gap-3">
              <input type="checkbox" className="mt-1 h-5 w-5 accent-primari" checked={form.propi} onChange={(e) => setForm({ ...form, propi: e.target.checked })} />
              <span className="block text-[15px] font-semibold">{t.perHorariPropi}</span>
            </label>
            {form.propi ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <CampHora etiqueta={t.perHoraInici} valor={form.hIni} onCanvi={(v) => setForm({ ...form, hIni: v })} />
                <CampHora etiqueta={t.perHoraFi} valor={form.hFi} error={errors.hora} onCanvi={(v) => setForm({ ...form, hFi: v })} />
              </div>
            ) : null}
            <SelectorColor categoria="lectiu" valor={form.color} onCanvi={(c) => setForm({ ...form, color: c })} />
            <label className="flex min-h-11 items-start gap-3">
              <input type="checkbox" className="mt-1 h-5 w-5 accent-primari" checked={form.mostra} onChange={(e) => setForm({ ...form, mostra: e.target.checked })} />
              <span className="block text-[15px] font-semibold">{t.mostraNomPeriode}</span>
            </label>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secundari" onClick={() => setForm(null)}>{ca.comu.cancela}</Button>
              <Button carregant={desant} onClick={() => void desa()}>{ca.comu.desa}</Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Confirma obert={esborra !== null} titol={t.perEsborraTitol} text={esborra ? t.perEsborraText(esborra.nom) : ''} si={ca.comu.esborra} carregant={desant} onSi={() => void confirmaEsborra()} onNo={() => setEsborra(null)} />
    </div>
  )
}
