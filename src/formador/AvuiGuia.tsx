import { Link } from 'react-router-dom'
import { ca } from '../i18n/ca'
import { data as formataData } from '../lib/format'
import { Badge, Card } from '../ui'
import { Activitat, Barres, Donut, FranjaResum, TargetaKpi } from '../ui/Grafics'
import type { Curs } from './Cursos'


// activitat recent, quesito d'estat i barres d'entrades per hora. Tot sobre les dades de f_avui.
type Fila = {
  alumne_id: string; nom: string; estat: 'dins' | 'sortit' | 'sense_marca'
  primera_entrada: string | null; darrera_marca: string | null; avisos_nous: number
}

const minuts = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))

/** Acumulat de marques al llarg del temps, en 8 passos (per al sparkline). */
function acumulat(hores: (string | null)[]): number[] | undefined {
  const m = hores.filter((h): h is string => !!h).map(minuts).sort((a, b) => a - b)
  if (m.length < 2 || m[0] === m[m.length - 1]) return undefined
  const ini = m[0]
  const fi = m[m.length - 1]
  return Array.from({ length: 8 }, (_, k) => {
    const lim = ini + ((fi - ini) * k) / 7
    return m.filter((x) => x <= lim).length
  })
}

export function AvuiResum({ llista, curs, dia, esAvui }: { llista: Fila[]; curs: Curs; dia: string; esAvui: boolean }) {
  const t = ca.formador.guia
  const dins = llista.filter((f) => f.estat === 'dins').length
  const sortits = llista.filter((f) => f.estat === 'sortit').length
  const senseMarca = llista.filter((f) => f.estat === 'sense_marca').length
  const avisos = llista.reduce((n, f) => n + f.avisos_nous, 0)
  return (
    <>
      <FranjaResum
        camps={[
          { etiqueta: t.resumCurs, valor: curs.nom },
          { etiqueta: t.resumAlumnes, valor: <span className="hora">{llista.length}</span> },
          { etiqueta: t.resumHorari, valor: <span className="hora">{curs.hora_inici.slice(0, 5)} – {curs.hora_fi.slice(0, 5)}</span> },
        ]}
        badge={<Badge to="in">{esAvui ? ca.formador.avuiPantalla.avuiEtiqueta : formataData(dia)}</Badge>}
      />

      <div className="cp-kpi-grid">
        <TargetaKpi etiqueta={t.kpiDins} valor={<span className="hora">{dins}</span>} nota={t.deTotal(llista.length)} to="brand" icona="assistit" valors={acumulat(llista.map((f) => f.primera_entrada))} />
        <TargetaKpi etiqueta={t.kpiSortits} valor={<span className="hora">{sortits}</span>} nota={t.deTotal(llista.length)} to="navy" icona="sortida" valors={acumulat(llista.filter((f) => f.estat === 'sortit').map((f) => f.darrera_marca))} />
        <TargetaKpi etiqueta={t.kpiSenseMarca} valor={<span className="hora">{senseMarca}</span>} nota={t.deTotal(llista.length)} to="gris" icona="absent" />
        <TargetaKpi etiqueta={t.kpiAvisos} valor={<span className="hora">{avisos}</span>} nota={avisos > 0 ? t.pendents : undefined} to="orange" icona="avisos" enllac="../avisos" />
      </div>
    </>
  )
}

export function AvuiGrafics({ llista }: { llista: Fila[] }) {
  const t = ca.formador.guia
  const dins = llista.filter((f) => f.estat === 'dins').length
  const sortits = llista.filter((f) => f.estat === 'sortit').length
  const senseMarca = llista.filter((f) => f.estat === 'sense_marca').length
  // Barres: primeres entrades per hora
  const hores = llista.map((f) => f.primera_entrada).filter((h): h is string => !!h).map((h) => Number(h.slice(0, 2)))
  const lo = hores.length ? Math.min(...hores) : 0
  const hi = hores.length ? Math.max(Math.max(...hores), lo + 4) : 0
  const compta = new Map<number, number>()
  hores.forEach((h) => compta.set(h, (compta.get(h) ?? 0) + 1))
  const maxH = Math.max(0, ...compta.values())
  const categories = hores.length
    ? Array.from({ length: hi - lo + 1 }, (_, k) => {
      const h = lo + k
      const v = compta.get(h) ?? 0
      return { etiqueta: `${String(h).padStart(2, '0')}h`, valors: [v], tons: [v === maxH && v > 0 ? ('accent' as const) : ('navy' as const)] }
    })
    : []

  // Feed: últimes marques
  const fets = llista
    .filter((f) => f.darrera_marca && f.estat !== 'sense_marca')
    .sort((a, b) => (b.darrera_marca ?? '').localeCompare(a.darrera_marca ?? ''))
    .slice(0, 6)
    .map((f) => ({ id: f.alumne_id, nom: f.nom, accio: f.estat === 'dins' ? t.haEntrat : t.haSortit, hora: f.darrera_marca ?? '' }))

  return (
    <>
      <div className="cp-fila-2">
        <Card className="cp-panell">
          <div className="cp-panell-cap">
            <div><h2>{t.activitat}</h2><p>{t.activitatSub}</p></div>
            <Link to="../marcatges" className="cp-enllac-detall">{t.veureTots}</Link>
          </div>
          {fets.length ? <Activitat fets={fets} /> : <p className="cp-buit">{t.activitatBuida}</p>}
        </Card>
        <Card className="cp-panell">
          <div className="cp-panell-cap"><div><h2>{t.estatAlumnes}</h2><p>{t.estatSub(llista.length)}</p></div></div>
          <Donut
            resum={`${t.kpiDins}: ${dins}, ${t.kpiSortits}: ${sortits}, ${t.kpiSenseMarca}: ${senseMarca}`}
            centre={<span className="hora">{llista.length}</span>} subtitol={t.alumnes}
            parts={[
              { etiqueta: t.kpiDins, valor: dins, to: 'navy' },
              { etiqueta: t.kpiSortits, valor: sortits, to: 'accent' },
              { etiqueta: t.kpiSenseMarca, valor: senseMarca, to: 'gris' },
            ]}
          />
        </Card>
      </div>

      <Card className="cp-panell">
        <div className="cp-panell-cap"><div><h2>{t.entradesTitol}</h2><p>{t.entradesSub}</p></div></div>
        {categories.length ? (
          <Barres categories={categories} series={[{ nom: t.alumnesU, to: 'navy' }]} alt={200} resum={t.entradesTitol} />
        ) : <p className="cp-buit">{t.entradesBuit}</p>}
      </Card>
    </>
  )
}
