import { useEffect, useState } from 'react'
import { ca } from '../i18n/ca'
import { rpcFormador } from '../lib/api'
import { dataLlarga, diesEntre, hhmm } from '../lib/dates'
import { Badge, Button, CampData, CampHora, Field, Modal, SelectorColor, useToast } from '../ui'
import { missatge, TO_TIPUS, type Color, type Excepcio, type Festiu } from './calTipus'
import { permet } from './paleta'
import type { Curs } from './Cursos'

type Estat = 'normal' | 'festiu' | 'no_lectiu' | 'horari_especial' | 'lectiu_extra'
export type PropostaDia = { data: string; fixa: boolean; estat?: Estat }

const minuts = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
const MAX_DIES = 120

/** Un sol formulari per a tots els dies especials: festiu, no lectiu, horari especial i dia lectiu extra. */
export function ModalDia({ proposta, curs, cursos, festius, excepcions, onTanca, onCanvi }: {
  proposta: PropostaDia | null
  curs: Curs
  cursos: Curs[]
  festius: Festiu[]
  excepcions: Excepcio[]
  onTanca: () => void
  onCanvi: () => void
}) {
  // El contingut es munta només quan hi ha proposta: l'estat s'inicia a cada obertura
  return (
    <Modal obert={proposta !== null} titol={ca.calendari.diaTitol} onTanca={onTanca}>
      {proposta ? <Cos proposta={proposta} curs={curs} cursos={cursos} festius={festius} excepcions={excepcions} onTanca={onTanca} onCanvi={onCanvi} /> : null}
    </Modal>
  )
}

function Cos({ proposta, curs, cursos, festius, excepcions, onTanca, onCanvi }: {
  proposta: PropostaDia; curs: Curs; cursos: Curs[]; festius: Festiu[]; excepcions: Excepcio[]; onTanca: () => void; onCanvi: () => void
}) {
  const t = ca.calendari
  const avisa = useToast()
  const [data, setData] = useState(proposta.data)
  const festiuAct = festius.find((f) => f.data === data)
  const excAct = excepcions.find((x) => x.data === data)
  const hiHaEspecial = !!(festiuAct || excAct)
  const estatInicial: Estat = proposta.estat ?? festiuAct?.tipus ?? excAct?.tipus ?? 'festiu'
  const [estat, setEstat] = useState<Estat>(estatInicial)
  const [nom, setNom] = useState(festiuAct?.nom ?? '')
  const [hIni, setHIni] = useState(hhmm(excAct?.hora_inici) || hhmm(curs.hora_inici))
  const [hFi, setHFi] = useState(hhmm(excAct?.hora_fi) || hhmm(curs.hora_fi))
  const [motiu, setMotiu] = useState(excAct?.motiu ?? '')
  const [color, setColor] = useState<Color | null>(festiuAct?.color ?? excAct?.color ?? null)
  const [mostra, setMostra] = useState(festiuAct?.mostra_nom ?? excAct?.mostra_nom ?? true)
  const [fins, setFins] = useState('')
  const [saltaCap, setSaltaCap] = useState(true)
  const [altres, setAltres] = useState<string[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [desant, setDesant] = useState(false)

  const esFestiu = estat === 'festiu' || estat === 'no_lectiu'
  const esExc = estat === 'horari_especial' || estat === 'lectiu_extra'
  // Si en canviar l'estat el color triat no és de la nova categoria, es torna al color per defecte
  useEffect(() => {
    if (!permet(esFestiu ? 'festiu' : 'excepcio', color)) setColor(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [esFestiu, esExc])
  const altresCursos = cursos.filter((c) => c.id !== curs.id)
  const nouDia = !proposta.fixa
  const opcions: { v: Estat; text: string }[] = [
    ...(hiHaEspecial ? [{ v: 'normal' as Estat, text: t.diaNormal }] : []),
    { v: 'festiu', text: t.diaFestiu },
    { v: 'no_lectiu', text: t.diaNoLectiu },
    { v: 'horari_especial', text: t.diaEspecial },
    { v: 'lectiu_extra', text: t.diaExtra },
  ]

  const canviaData = (v: string) => {
    setData(v)
    if (estat === 'normal') setEstat('festiu')
    // En triar una data que ja té un dia especial, el formulari s'hi adapta
    const f = festius.find((x) => x.data === v)
    const x = excepcions.find((y) => y.data === v)
    if (f) { setEstat(f.tipus); setNom(f.nom); setColor(f.color); setMostra(f.mostra_nom) }
    else if (x) { setEstat(x.tipus); setHIni(hhmm(x.hora_inici) || hIni); setHFi(hhmm(x.hora_fi) || hFi); setMotiu(x.motiu ?? ''); setColor(x.color); setMostra(x.mostra_nom) }
  }

  const desa = async () => {
    const e: Record<string, string> = {}
    if (!data) e.data = t.diaDataFalta
    if (esFestiu && !nom.trim()) e.nom = t.diaNomFalta
    if (estat === 'horari_especial') {
      if (!hIni || !hFi) e.hora = t.diaHoraFalta
      else if (minuts(hFi) <= minuts(hIni)) e.hora = t.diaHoraOrdre
    }
    if (esFestiu && nouDia && fins) {
      if (fins <= data) e.fins = t.diaFinsOrdre
      else if (diesEntre(data, fins) > MAX_DIES) e.fins = t.diaFinsMassa
    }
    setErrors(e)
    if (Object.keys(e).length) return

    setDesant(true)
    try {
      if (estat === 'normal') {
        if (festiuAct) await rpcFormador('f_festiu_esborrar', { p_curs: curs.id, p_data: data })
        if (excAct) await rpcFormador('f_excepcio_esborrar', { p_curs: curs.id, p_data: data })
        avisa('ok', t.diaTreuEspecial)
      } else if (esFestiu) {
        // El servidor treu l'excepció del mateix dia dins la mateixa operació (14.CalendariAlumnes.sql)
        const cs = [curs.id, ...altres]
        if (nouDia && fins) {
          const n = await rpcFormador<number>('f_festiu_interval', { p_cursos: cs, p_des: data, p_fins: fins, p_nom: nom.trim(), p_tipus: estat, p_salta_caps: saltaCap, p_color: color, p_mostra_nom: mostra })
          avisa('ok', n > 1 ? t.diaDesatMolts(n) : t.diaDesat)
        } else {
          await rpcFormador('f_festiu_desar', { p_cursos: cs, p_data: data, p_nom: nom.trim(), p_tipus: estat, p_color: color, p_mostra_nom: mostra })
          avisa('ok', t.diaDesat)
        }
      } else {
        await rpcFormador('f_excepcio_desar', {
          p_curs: curs.id, p_data: data, p_tipus: estat,
          p_hora_inici: estat === 'horari_especial' ? hIni : null, p_hora_fi: estat === 'horari_especial' ? hFi : null,
          p_motiu: motiu.trim() || null, p_color: color, p_mostra_nom: mostra,
        })
        avisa('ok', t.diaDesat)
      }
      onTanca()
    } catch (er) {
      const m = missatge(er, ca.comu.errorGeneric)
      setErrors({ general: m })
    }
    setDesant(false)
    onCanvi()
  }

  return (
    <div className="grid gap-4">
      {errors.general ? <p role="alert" className="rounded-xl border border-er-vora bg-er-bg p-3 font-semibold text-er-fg">{errors.general}</p> : null}
      {proposta.fixa ? (
        <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
          {dataLlarga(data)}
          {festiuAct ? <Badge to={TO_TIPUS[festiuAct.tipus]}>{t.tipus[festiuAct.tipus]}</Badge> : null}
          {excAct ? <Badge to={TO_TIPUS[excAct.tipus]}>{t.tipus[excAct.tipus]}</Badge> : null}
        </p>
      ) : (
        <CampData etiqueta={t.diaData} valor={data} error={errors.data} onCanvi={canviaData} />
      )}

      <fieldset>
        <legend className="mb-1 text-[15px] font-semibold">{t.diaEstat}</legend>
        <div className="grid gap-1">
          {opcions.map((o) => (
            <label key={o.v} className="flex min-h-11 items-center gap-3 rounded-xl px-1">
              <input type="radio" name="estat-dia" className="h-5 w-5 accent-primari" checked={estat === o.v} onChange={() => setEstat(o.v)} />
              <span className="text-[15px]">{o.text}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {esFestiu ? (
        <>
          <Field etiqueta={t.diaNom} ajuda={t.diaNomAjuda} value={nom} maxLength={80} error={errors.nom} onChange={(e) => setNom(e.target.value)} />
          {nouDia ? (
            <>
              <CampData etiqueta={t.diaFins} valor={fins} ajuda={t.diaFinsAjuda} error={errors.fins} onCanvi={setFins} />
              {fins ? (
                <label className="flex min-h-11 items-center gap-3">
                  <input type="checkbox" className="h-5 w-5 accent-primari" checked={saltaCap} onChange={(e) => setSaltaCap(e.target.checked)} />
                  <span className="text-[15px] font-semibold">{t.diaSaltaCap}</span>
                </label>
              ) : null}
            </>
          ) : null}
          {altresCursos.length > 0 ? (
            <fieldset>
              <legend className="mb-1 text-[15px] font-semibold">{t.diaAltres}</legend>
              {altresCursos.map((c) => (
                <label key={c.id} className="flex min-h-11 items-center gap-3">
                  <input type="checkbox" className="h-5 w-5 accent-primari" checked={altres.includes(c.id)} onChange={(e) => setAltres(e.target.checked ? [...altres, c.id] : altres.filter((x) => x !== c.id))} />
                  <span className="text-[15px]">{c.nom}</span>
                </label>
              ))}
            </fieldset>
          ) : null}
        </>
      ) : null}

      {estat === 'horari_especial' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <CampHora etiqueta={ca.calendari.perHoraInici} valor={hIni} onCanvi={setHIni} />
          <CampHora etiqueta={ca.calendari.perHoraFi} valor={hFi} error={errors.hora} onCanvi={setHFi} />
        </div>
      ) : null}
      {estat === 'lectiu_extra' ? <p className="text-text2">{t.diaExtraText(hhmm(curs.hora_inici), hhmm(curs.hora_fi))}</p> : null}
      {esExc ? <Field etiqueta={t.diaMotiu} value={motiu} maxLength={120} onChange={(e) => setMotiu(e.target.value)} /> : null}

      {estat !== 'normal' ? (
        <>
          <SelectorColor categoria={esFestiu ? 'festiu' : 'excepcio'} valor={color} onCanvi={setColor} />
          <label className="flex min-h-11 items-start gap-3">
            <input type="checkbox" className="mt-1 h-5 w-5 accent-primari" checked={mostra} onChange={(e) => setMostra(e.target.checked)} />
            <span className="block text-[15px] font-semibold">{t.mostraNomDia}</span>
          </label>
        </>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secundari" onClick={onTanca}>{ca.comu.cancela}</Button>
        <Button carregant={desant} onClick={() => void desa()}>{t.diaDesa}</Button>
      </div>
    </div>
  )
}
