import { ca } from '../i18n/ca'
import { BarresH, Donut, Pastis } from '../ui/Grafics'
import type { GraficCalc } from './informeGrafics'

const g = ca.generador

/** Un gràfic del resultat. Mateix component a la pantalla i a la impressió (només HTML/SVG: no mesura res). */
export function GraficInforme({ gr }: { gr: GraficCalc }) {
  const buit = gr.parts.length === 0 || gr.parts.every((p) => p.valor === 0)
  // Un quesito o un anell només tenen sentit si les parts sumen un total: amb mitjanes es dibuixen barres
  const tipus = gr.totalText === '' ? 'barres' : gr.tipus
  const mida = Math.max(12, Math.min(26, Math.floor(88 / (0.62 * Math.max(gr.totalText.length, 3)))))
  return (
    <figure className="cp-grafic-inf">
      <figcaption>{gr.titol}</figcaption>
      {buit ? <p className="cp-grafic-buit">{g.graficBuit}</p>
        : tipus === 'pastis' ? <Pastis parts={gr.parts} resum={gr.resum} />
        : tipus === 'anell' ? <Donut parts={gr.parts} centre={<span style={{ fontSize: `${mida}px` }}>{gr.totalText}</span>} subtitol={g.graficTotal} resum={gr.resum} />
        : <BarresH parts={gr.parts} resum={gr.resum} />}
    </figure>
  )
}

export function GraficsInforme({ grafics }: { grafics: GraficCalc[] }) {
  if (!grafics.length) return null
  return <div className="cp-grafics-inf">{grafics.map((x, i) => <GraficInforme key={i} gr={x} />)}</div>
}
