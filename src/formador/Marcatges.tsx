import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ca } from '../i18n/ca'
import { avuiIso, sumaDies } from '../lib/dates'
import { supabase } from '../lib/supabase'
import { Badge, Card, CampData, DataTable, Empty, ErrorState, Select, Spinner } from '../ui'
import { missatge } from './calTipus'
import { useCursos } from './Cursos'
import { CAP, TOTS, useFiltreCurs } from './filtreCurs'
import { FranjaCurs } from './FranjaCurs'

type Marca = {
  id: number; alumne_id: string; tipus: 'ENTRADA' | 'SORTIDA'; moment: string; dia: string
  origen: 'mobil' | 'pc_aula' | 'formador'; a_la_xarxa: boolean | null; equip: string | null; motiu: string | null; anulat: boolean
}
type Alu = { id: string; num: number; nom: string; curs_id: string | null }

const t = ca.marcatges
const LIMIT = 1000
const hhmmMadrid = (iso: string) =>
  new Intl.DateTimeFormat('ca-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))
const ddmmaaaa = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`

/** Tots els marcatges (entrades i sortides) dels alumnes, per rang de dates i curs. */
export default function Marcatges() {
  const { cursos } = useCursos()
  const { filtre, setFiltre, nom: nomFiltre, carregat } = useFiltreCurs('marcatges', true)
  const [des, setDes] = useState(sumaDies(avuiIso(), -6))
  const [fins, setFins] = useState(avuiIso())
  const [anullats, setAnullats] = useState(false)
  const [marques, setMarques] = useState<Marca[] | null>(null)
  const [alumnes, setAlumnes] = useState<Alu[]>([])
  const [error, setError] = useState('')
  const invertit = !!des && !!fins && des > fins

  const carrega = useCallback(async () => {
    if (!des || !fins || des > fins) return
    try {
      const [m, a] = await Promise.all([
        supabase.from('fitxatges').select('id,alumne_id,tipus,moment,dia,origen,a_la_xarxa,equip,motiu,anulat')
          .gte('dia', des).lte('dia', fins).order('moment', { ascending: false }).limit(LIMIT + 1),
        supabase.from('alumnes').select('id,num,nom,curs_id'),
      ])
      if (m.error) throw m.error
      if (a.error) throw a.error
      setMarques(m.data as Marca[])
      setAlumnes(a.data as Alu[])
      setError('')
    } catch (e) {
      setError(missatge(e, ca.comu.errorGeneric))
    }
  }, [des, fins])

  useEffect(() => {
    setMarques(null)
    void carrega()
  }, [carrega])

  const alu = useMemo(() => Object.fromEntries(alumnes.map((a) => [a.id, a])), [alumnes])
  const nomCurs = useMemo(() => Object.fromEntries(cursos.map((c) => [c.id, c.nom])), [cursos])
  const tallat = (marques?.length ?? 0) > LIMIT
  const files = useMemo(() => (marques ?? []).slice(0, LIMIT).filter((m) => {
    if (m.anulat && !anullats) return false
    const c = alu[m.alumne_id]?.curs_id ?? null
    return filtre === TOTS || (filtre === CAP ? c === null : c === filtre)
  }), [marques, anullats, alu, filtre])

  const origen = (o: Marca['origen']) => (o === 'mobil' ? t.mobil : o === 'pc_aula' ? t.pcAula : t.formador)
  const lloc = (m: Marca) => (m.a_la_xarxa === null ? '' : m.a_la_xarxa ? t.alCentre : t.fora)

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="text-2xl font-bold">{t.titol}</h1>
        <p className="mt-1 text-text2">{t.text}</p>
      </div>
      <FranjaCurs nom={nomFiltre} camps={[{ etiqueta: t.resumMarques, valor: <span className="hora">{marques ? files.length : '—'}</span> }, { etiqueta: t.resumPeriode, valor: <span className="hora">{des && fins ? `${ddmmaaaa(des)} – ${ddmmaaaa(fins)}` : '—'}</span> }]} />

      <Card className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Select etiqueta={t.filtreCurs} value={filtre} onChange={(e) => setFiltre(e.target.value)}>
          <option value={TOTS}>{ca.alumnes.totsCursos}</option>
          {cursos.map((c) => <option key={c.id} value={c.id}>{c.nom}{c.actiu ? '' : ' (inactiu)'}</option>)}
          <option value={CAP}>{ca.alumnes.senseCurs}</option>
        </Select>
        <CampData etiqueta={t.des} valor={des} onCanvi={setDes} anyMax={new Date().getFullYear()} />
        <CampData etiqueta={t.fins} valor={fins} onCanvi={setFins} anyMax={new Date().getFullYear()} />
        <label className="flex min-h-11 items-center gap-2 text-[15px]">
          <input type="checkbox" className="h-5 w-5" checked={anullats} onChange={(e) => setAnullats(e.target.checked)} />
          {t.mostraAnullats}
        </label>
      </Card>
      {invertit ? <p role="alert" className="text-er-fg">{t.datesInvertides}</p> : null}
      {tallat ? <p role="status" className="text-av-fg">{t.limit(LIMIT)}</p> : null}

      {error && !marques ? <ErrorState titol={t.errorCarrega} detall={error} onReintenta={() => void carrega()} /> : null}
      {!marques && !error && !invertit && carregat ? <Spinner etiqueta={ca.comu.carregant} /> : null}
      {marques && files.length === 0 ? <Empty titol={t.cap} text={t.capText} /> : null}
      {marques && files.length > 0 ? (
        <DataTable imprimible={{ titol: ca.impressio.titols.marcatges }}
          files={files} id={(m) => String(m.id)} etiqueta={t.titol}
          columnes={[
            { clau: 'data', titol: t.colData, cel: (m) => <span className="hora">{ddmmaaaa(m.dia)}</span>, valor: (m) => ddmmaaaa(m.dia), ordre: (m) => m.moment },
            { clau: 'hora', titol: t.colHora, cel: (m) => <span className="hora">{hhmmMadrid(m.moment)}</span>, valor: (m) => hhmmMadrid(m.moment) },
            { clau: 'alumne', titol: t.colAlumne, cel: (m) => <Link to={`/formador/alumnes/${m.alumne_id}`} className="font-semibold text-enllac underline">{alu[m.alumne_id]?.nom ?? '—'}</Link>, valor: (m) => alu[m.alumne_id]?.nom },
            { clau: 'curs', titol: t.colCurs, cel: (m) => { const c = alu[m.alumne_id]?.curs_id; return c ? nomCurs[c] ?? '—' : <Badge to="ne">{ca.alumnes.senseCurs}</Badge> }, valor: (m) => { const c = alu[m.alumne_id]?.curs_id; return c ? nomCurs[c] : ca.alumnes.senseCurs } },
            { clau: 'tipus', titol: t.colTipus, cel: (m) => <Badge to={m.tipus === 'ENTRADA' ? 'ok' : 'av'}>{m.tipus === 'ENTRADA' ? t.entrada : t.sortida}</Badge>, valor: (m) => (m.tipus === 'ENTRADA' ? t.entrada : t.sortida) },
            { clau: 'origen', titol: t.colOrigen, cel: (m) => origen(m.origen), valor: (m) => origen(m.origen) },
            { clau: 'lloc', titol: t.colLloc, cel: (m) => lloc(m) || '—', valor: (m) => lloc(m) },
            { clau: 'equip', titol: t.colEquip, cel: (m) => m.equip ?? '—', valor: (m) => m.equip },
            {
              clau: 'nota', titol: t.colNota,
              cel: (m) => (m.anulat ? <span className="inline-flex flex-wrap items-center gap-2"><Badge to="er">{t.anulat}</Badge>{m.motiu}</span> : m.motiu ?? '—'),
              valor: (m) => (m.anulat ? `${t.anulat}${m.motiu ? ` · ${m.motiu}` : ''}` : m.motiu),
            },
          ]}
        />
      ) : null}
    </div>
  )
}
