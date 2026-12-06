import { ca } from '../i18n/ca'
import { durada } from '../lib/format'
import { Card } from '../ui'
import { Anell, Barres, Donut } from '../ui/Grafics'

// TEMA-NOU · Gràfics de la guia d'estil per a Informes i per a la fitxa de l'alumne (només amb l'estètica «guia»).
type Tot = {
  dies_lectius: number; dies_assistits: number; faltes_avisades: number; faltes_sense_avis: number
  minuts_esperats: number; minuts_ordinaris: number; minuts_ampliats: number; pct_assistencia: number
}
type Fila = { alumne_id: string; nom: string; totals: Tot }

const suma = (v: Tot[], k: keyof Tot) => v.reduce((n, x) => n + x[k], 0)
const hores = (m: number) => Math.round(m / 6) / 10

export function InformesGuia({ files }: { files: Fila[] }) {
  const t = ca.formador.guia
  const tots = files.map((f) => f.totals)
  const amb = files.filter((f) => f.totals.dies_lectius > 0)
  const assistits = suma(tots, 'dies_assistits')
  const lectius = suma(tots, 'dies_lectius')
  const avisades = suma(tots, 'faltes_avisades')
  const senseAvis = suma(tots, 'faltes_sense_avis')
  const fetes = suma(tots, 'minuts_ordinaris')
  const esperades = suma(tots, 'minuts_esperats')
  const ampliades = suma(tots, 'minuts_ampliats')
  const bona = amb.filter((f) => f.totals.pct_assistencia >= 90).length
  const mitjana = amb.filter((f) => f.totals.pct_assistencia >= 75 && f.totals.pct_assistencia < 90).length
  const baixa = amb.filter((f) => f.totals.pct_assistencia < 75).length
  const primers = amb.slice(0, 16)
  const prenom = (n: string) => n.trim().split(/\s+/)[0]

  return (
    <div className="no-imprimir grid gap-4">
      <div className="cp-rings">
        <Anell
          titol={t.anellAssist} valor={assistits} total={lectius} to="navy"
          indicadors={[{ text: t.indAssistits(assistits), to: 'ok' }, { text: t.indAvisades(avisades), to: 'gris' }, { text: t.indSenseAvis(senseAvis), to: 'orange' }]}
        />
        <Anell
          titol={t.anellHores} valor={Math.round(fetes / 60)} total={Math.round(esperades / 60)} to="accent"
          indicadors={[{ text: t.indFetes(durada(fetes)), to: 'ok' }, { text: t.indEsperades(durada(esperades)), to: 'gris' }, { text: t.indAmpliades(durada(ampliades)), to: 'gris' }]}
        />
        <Anell
          titol={t.anellAlumnes} valor={bona} total={amb.length} to="ok"
          indicadors={[{ text: t.indBona(bona), to: 'ok' }, { text: t.indMitjana(mitjana), to: 'gris' }, { text: t.indBaixa(baixa), to: 'orange' }]}
          enllac={{ text: t.veureDetall, a: '../alumnes' }}
        />
      </div>

      <div className="cp-fila-informes">
        <Card className="cp-panell">
          <div className="cp-panell-cap"><div><h2>{t.horesTitol}</h2><p>{t.horesSub}</p></div></div>
          <Barres
            resum={t.horesTitol} alt={240} format={(n) => `${n}h`}
            series={[{ nom: t.serieEsperades, to: 'navy' }, { nom: t.serieFetes, to: 'accent' }]}
            categories={primers.map((f) => ({ etiqueta: prenom(f.nom), valors: [hores(f.totals.minuts_esperats), hores(f.totals.minuts_ordinaris)] }))}
          />
        </Card>
        <Card className="cp-panell">
          <div className="cp-panell-cap"><div><h2>{t.assistTitol}</h2><p>{t.assistSub}</p></div></div>
          <Donut
            resum={t.assistTitol} centre={<span className="hora">{lectius}</span>} subtitol={t.sessions}
            parts={[
              { etiqueta: t.assistits, valor: assistits, to: 'navy' },
              { etiqueta: t.faltesAvisades, valor: avisades, to: 'accent' },
              { etiqueta: t.faltesSenseAvis, valor: senseAvis, to: 'orange' },
            ]}
          />
        </Card>
      </div>

      <Card className="cp-panell">
        <div className="cp-panell-cap"><div><h2>{t.tendencia}</h2><p>{t.tendenciaSub}</p></div></div>
        <Barres
          resum={t.tendencia} alt={200} format={(n) => `${n}%`}
          series={[{ nom: '%', to: 'navy' }]}
          categories={primers.map((f) => ({ etiqueta: prenom(f.nom), valors: [f.totals.pct_assistencia], tons: [f.totals.pct_assistencia < 75 ? ('orange' as const) : f.totals.pct_assistencia < 90 ? ('brand' as const) : ('navy' as const)] }))}
        />
      </Card>
    </div>
  )
}

/** Fitxa de l'alumne: quesito d'assistència i anell d'hores, al costat de les xifres. */
export function FitxaGuia({ resum }: { resum: Tot }) {
  const t = ca.formador.guia
  if (resum.dies_lectius === 0) return null
  return (
    <div className="cp-fila-informes">
      <Card className="cp-panell">
        <div className="cp-panell-cap"><div><h2>{t.assistTitol}</h2><p>{t.assistSub}</p></div></div>
        <Donut
          resum={t.assistTitol} centre={<span className="hora">{resum.dies_lectius}</span>} subtitol={t.sessions}
          parts={[
            { etiqueta: t.assistits, valor: resum.dies_assistits, to: 'navy' },
            { etiqueta: t.faltesAvisades, valor: resum.faltes_avisades, to: 'accent' },
            { etiqueta: t.faltesSenseAvis, valor: resum.faltes_sense_avis, to: 'orange' },
          ]}
        />
      </Card>
      <Anell
        titol={t.anellHores} valor={Math.round(resum.minuts_ordinaris / 60)} total={Math.round(resum.minuts_esperats / 60)} to="accent"
        indicadors={[{ text: t.indFetes(durada(resum.minuts_ordinaris)), to: 'ok' }, { text: t.indEsperades(durada(resum.minuts_esperats)), to: 'gris' }, { text: t.indAmpliades(durada(resum.minuts_ampliats)), to: 'gris' }]}
      />
    </div>
  )
}
