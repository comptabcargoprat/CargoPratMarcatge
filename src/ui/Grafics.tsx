import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icona, type NomIcona } from './Icona'


// SVG net, sense degradats ni ombres: colors només de la paleta corporativa (classes cp-* a tema.guia.css).

export type To = 'navy' | 'brand' | 'accent' | 'orange' | 'ok' | 'gris'

const PUNTS = 'M'

/** Iniciais per a avatars: nom i dos cognoms (3 lletres) si hi són totes; amb 2 paraules, 2; amb 1, 1.
 *  Amb més de tres paraules (noms compostos) es pren la primera i les dues últimes. */
export function iniciais(nom: string): string {
  const p = nom.trim().split(/\s+/).filter(Boolean)
  const triades = p.length >= 3 ? [p[0], p[p.length - 2], p[p.length - 1]] : p
  return triades.map((x) => x[0]).join('').toUpperCase() || '·'
}
const TONS_AVATAR: To[] = ['navy', 'accent', 'orange', 'ok', 'brand']
export function tonAvatar(clau: string): To {
  let h = 0
  for (const c of clau) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return TONS_AVATAR[h % TONS_AVATAR.length]
}

/* ---------- Sparkline ---------- */
function camiSuau(v: number[], w: number, h: number, pad = 3): { linia: string; area: string } {
  const max = Math.max(...v)
  const min = Math.min(...v)
  const dx = w / (v.length - 1)
  const y = (n: number) => (max === min ? h / 2 : h - pad - ((n - min) / (max - min)) * (h - pad * 2))
  const pts = v.map((n, i) => [i * dx, y(n)] as const)
  let d = `${PUNTS}${pts[0][0]},${pts[0][1]}`
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]
    const [x1, y1] = pts[i]
    const cx = (x0 + x1) / 2
    d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`
  }
  return { linia: d, area: `${d} L${w},${h} L0,${h} Z` }
}

export function Sparkline({ valors, to }: { valors: number[]; to: To }) {
  if (valors.length < 2) return null
  const { linia, area } = camiSuau(valors, 100, 34)
  return (
    <svg className="cp-spark" viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true">
      <path d={area} className={`cp-fill-${to}`} opacity="0.10" />
      <path d={linia} className={`cp-stroke-${to}`} fill="none" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
    </svg>
  )
}

/* ---------- Targeta KPI (etiqueta, cifra, delta/nota, icona en cercle i sparkline) ---------- */
export function TargetaKpi({ etiqueta, valor, nota, to, icona, valors, enllac }: {
  etiqueta: string; valor: ReactNode; nota?: ReactNode; to: To; icona: NomIcona; valors?: number[]; enllac?: string
}) {
  const cos = (
    <>
      <div className="cp-kpi-cap">
        <span className="cp-kpi-etiqueta">{etiqueta}</span>
        <span className={`cp-cercle cp-cercle-${to}`}><Icona nom={icona} className="h-[18px] w-[18px]" /></span>
      </div>
      <div className="cp-kpi-valor">{valor}</div>
      {nota ? <div className="cp-kpi-nota">{nota}</div> : null}
      {valors ? <Sparkline valors={valors} to={to} /> : null}
    </>
  )
  return enllac ? <Link to={enllac} className="cp-kpi" data-ui="card">{cos}</Link> : <div className="cp-kpi" data-ui="card">{cos}</div>
}

/* ---------- Barres (simples o agrupades) ---------- */
export type Categoria = { etiqueta: string; valors: number[]; tons?: To[] }
export type SerieBarres = { nom: string; to: To }

function escalaNeta(max: number, passos = 4): { tope: number; marques: number[] } {
  if (max <= 0) return { tope: passos, marques: Array.from({ length: passos + 1 }, (_, i) => i) }
  const brut = max / passos
  const pot = Math.pow(10, Math.floor(Math.log10(brut)))
  const f = brut / pot
  const pas = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pot
  return { tope: pas * passos, marques: Array.from({ length: passos + 1 }, (_, i) => i * pas) }
}

export function Barres({ categories, series, alt = 220, format = (n: number) => String(n), resum }: {
  categories: Categoria[]; series: SerieBarres[]; alt?: number; format?: (n: number) => string; resum: string
}) {
  const n = categories.length
  // Es dibuixa a mida real (1 unitat = 1 px) perquè el text no s'escali
  const caixa = useRef<HTMLDivElement>(null)
  const [ample, setAmple] = useState(560)
  useEffect(() => {
    const el = caixa.current
    if (!el) return
    const mesura = () => setAmple(Math.round(el.clientWidth) || 560)
    mesura()
    const ro = new ResizeObserver(mesura)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const W = Math.max(ample, n * 40 + 52)
  const pl = 44, pr = 8, pt = 10, pb = 28
  const max = Math.max(0, ...categories.flatMap((c) => c.valors))
  const { tope, marques } = escalaNeta(max)
  const alcada = alt - pt - pb
  const grup = (W - pl - pr) / Math.max(n, 1)
  const amplada = Math.min(26, (grup * 0.62) / series.length)
  const y = (v: number) => pt + alcada - (v / tope) * alcada
  const barra = (x: number, v: number) => {
    const h = Math.max((v / tope) * alcada, v > 0 ? 2 : 0)
    if (h === 0) return ''
    const yy = pt + alcada - h
    const r = Math.min(5, amplada / 2, h)
    return `M${x},${yy + h} V${yy + r} Q${x},${yy} ${x + r},${yy} H${x + amplada - r} Q${x + amplada},${yy} ${x + amplada},${yy + r} V${yy + h} Z`
  }
  return (
    <div className="cp-grafic">
      {series.length > 1 ? (
        <ul className="cp-llegenda" aria-hidden="true">
          {series.map((s) => <li key={s.nom}><span className={`cp-punt cp-bg-${s.to}`} />{s.nom}</li>)}
        </ul>
      ) : null}
      <div className="cp-grafic-scroll" ref={caixa}>
        <svg viewBox={`0 0 ${W} ${alt}`} width={W} height={alt} role="img" aria-label={resum}>
          {marques.map((m) => (
            <g key={m}>
              <line x1={pl} x2={W - pr} y1={y(m)} y2={y(m)} className="cp-guia" strokeDasharray="4 4" />
              <text x={pl - 8} y={y(m) + 4} textAnchor="end" className="cp-eix">{format(m)}</text>
            </g>
          ))}
          {categories.map((c, i) => {
            const x0 = pl + grup * i + (grup - amplada * series.length - (series.length - 1) * 4) / 2
            return (
              <g key={c.etiqueta + i}>
                {c.valors.map((v, k) => (
                  <path key={k} d={barra(x0 + k * (amplada + 4), v)} className={`cp-fill-${c.tons?.[k] ?? series[k]?.to ?? 'navy'} cp-barra`} style={{ animationDelay: `${i * 35}ms` }}>
                    <title>{`${c.etiqueta} · ${series[k]?.nom ?? ''}: ${format(v)}`}</title>
                  </path>
                ))}
                <text x={pl + grup * i + grup / 2} y={alt - 8} textAnchor="middle" className="cp-eix">{c.etiqueta}</text>
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}

/* ---------- Quesito sòlid (pie) i anell multi-segment (donut) ---------- */
export type Part = { etiqueta: string; valor: number; to: To; text?: string }

function arcs(parts: Part[], r: number, cx: number, cy: number) {
  const total = parts.reduce((s, p) => s + p.valor, 0)
  let a0 = -Math.PI / 2
  return parts.filter((p) => p.valor > 0).map((p) => {
    const a1 = a0 + (p.valor / total) * Math.PI * 2
    const gran = a1 - a0 > Math.PI ? 1 : 0
    const unic = parts.filter((q) => q.valor > 0).length === 1
    const d = unic
      ? `M${cx},${cy - r} A${r},${r} 0 1 1 ${cx - 0.01},${cy - r} Z`
      : `M${cx},${cy} L${cx + r * Math.cos(a0)},${cy + r * Math.sin(a0)} A${r},${r} 0 ${gran} 1 ${cx + r * Math.cos(a1)},${cy + r * Math.sin(a1)} Z`
    a0 = a1
    return { p, d }
  })
}

function Llegenda({ parts, total, dues = false }: { parts: Part[]; total: number; dues?: boolean }) {
  return (
    <ul className={`cp-llegenda-llista ${dues ? 'cp-dues' : ''}`}>
      {parts.map((p) => (
        <li key={p.etiqueta}>
          <span className={`cp-punt cp-bg-${p.to}`} />
          <span className="cp-ll-nom">{p.etiqueta}</span>
          <span className="cp-ll-val">{p.text ?? p.valor}{total > 0 ? ` (${Math.round((100 * p.valor) / total)}%)` : ''}</span>
        </li>
      ))}
    </ul>
  )
}

export function Pastis({ parts, resum }: { parts: Part[]; resum: string }) {
  const total = parts.reduce((s, p) => s + p.valor, 0)
  return (
    <div className="cp-pastis">
      <svg viewBox="0 0 200 200" role="img" aria-label={resum} className="cp-pastis-svg">
        {arcs(parts, 96, 100, 100).map(({ p, d }) => <path key={p.etiqueta} d={d} className={`cp-fill-${p.to} cp-tall`}><title>{`${p.etiqueta}: ${p.text ?? p.valor}`}</title></path>)}
      </svg>
      <Llegenda parts={parts} total={total} dues />
    </div>
  )
}

export function Donut({ parts, centre, subtitol, resum }: { parts: Part[]; centre: ReactNode; subtitol: string; resum: string }) {
  const total = parts.reduce((s, p) => s + p.valor, 0)
  const R = 78
  const C = 2 * Math.PI * R
  let acc = 0
  const actius = parts.filter((p) => p.valor > 0)
  return (
    <div className="cp-donut">
      <div className="cp-donut-cos">
        <svg viewBox="0 0 200 200" role="img" aria-label={resum}>
          <circle cx="100" cy="100" r={R} fill="none" className="cp-pista" strokeWidth="22" />
          {total > 0 ? actius.map((p) => {
            const len = (p.valor / total) * C
            const gap = actius.length > 1 ? 3 : 0
            const el = (
              <circle key={p.etiqueta} cx="100" cy="100" r={R} fill="none" className={`cp-stroke-${p.to} cp-arc`} strokeWidth="22"
                strokeDasharray={`${Math.max(len - gap, 0.5)} ${C}`} strokeDashoffset={-acc} transform="rotate(-90 100 100)"><title>{`${p.etiqueta}: ${p.text ?? p.valor}`}</title></circle>
            )
            acc += len
            return el
          }) : null}
        </svg>
        <div className="cp-donut-centre"><strong>{centre}</strong><span>{subtitol}</span></div>
      </div>
      <Llegenda parts={parts} total={total} />
    </div>
  )
}

/** Mida (px) del text «valor/total» perquè càpiga dins l'anell (diàmetre interior ≈ 88 px) encara que tingui 4 xifres o més. */
export function midaCentre(valor: number, total: number): number {
  const caracters = String(valor).length + String(total).length + 1
  return Math.max(11, Math.min(24, Math.floor(88 / (caracters * 0.6))))
}

/* ---------- Targeta d'anell de progrés ---------- */
export function Anell({ titol, valor, total, to, indicadors, enllac }: {
  titol: string; valor: number; total: number; to: To
  indicadors: { text: string; to: 'ok' | 'orange' | 'gris' }[]
  enllac?: { text: string; a: string }
}) {
  const R = 54
  const C = 2 * Math.PI * R
  const f = total > 0 ? Math.min(valor / total, 1) : 0
  return (
    <section className="cp-card cp-anell" data-ui="card">
      <h3>{titol}</h3>
      <div className="cp-anell-cos">
        <svg viewBox="0 0 132 132" role="img" aria-label={`${titol}: ${valor}/${total}`}>
          <circle cx="66" cy="66" r={R} fill="none" className="cp-pista" strokeWidth="11" />
          <circle cx="66" cy="66" r={R} fill="none" className={`cp-stroke-${to} cp-arc`} strokeWidth="11" strokeLinecap="round"
            strokeDasharray={`${f * C} ${C}`} transform="rotate(-90 66 66)" />
        </svg>
        <div className="cp-donut-centre"><strong style={{ fontSize: `${midaCentre(valor, total)}px` }}>{valor}<em>/{total}</em></strong></div>
      </div>
      <ul className="cp-indicadors">
        {indicadors.map((i) => <li key={i.text}><span className={`cp-punt cp-bg-${i.to}`} />{i.text}</li>)}
      </ul>
      {enllac ? <Link to={enllac.a} className="cp-enllac-detall">{enllac.text} <Icona nom="baixa" className="h-3.5 w-3.5" /></Link> : null}
    </section>
  )
}

/* ---------- Franja de resum ---------- */
export function FranjaResum({ camps, badge }: { camps: { etiqueta: string; valor: ReactNode }[]; badge?: ReactNode }) {
  return (
    <section className="cp-franja" data-ui="card">
      {camps.map((c) => (
        <div key={c.etiqueta}><span>{c.etiqueta}</span><strong>{c.valor}</strong></div>
      ))}
      {badge ? <div className="cp-franja-badge">{badge}</div> : null}
    </section>
  )
}

/* ---------- Feed d'activitat ---------- */
export type Fet = { id: string; nom: string; accio: string; hora: string; to?: To }
export function Activitat({ fets }: { fets: Fet[] }) {
  return (
    <ul className="cp-feed">
      {fets.map((f) => (
        <li key={f.id}>
          <span className={`cp-avatar cp-bg-${f.to ?? tonAvatar(f.id)}`} aria-hidden="true">{iniciais(f.nom)}</span>
          <span className="cp-feed-text"><strong>{f.nom}</strong><span>{f.accio}</span></span>
          <time className="cp-feed-hora">{f.hora}</time>
        </li>
      ))}
    </ul>
  )
}

/** Barres horitzontals (etiqueta · barra · valor): llegeixen bé amb noms llargs i imprimeixen sense mesurar res. */
export function BarresH({ parts, resum }: { parts: Part[]; resum: string }) {
  const max = Math.max(...parts.map((p) => p.valor), 0)
  return (
    <ul className="cp-barresh" aria-label={resum}>
      {parts.map((p) => (
        <li key={p.etiqueta}>
          <span className="cp-bh-nom" title={p.etiqueta}>{p.etiqueta}</span>
          <span className="cp-bh-pista" aria-hidden="true"><span className={`cp-bh-barra cp-bg-${p.to}`} style={{ width: `${max > 0 ? Math.max((100 * p.valor) / max, p.valor > 0 ? 1.5 : 0) : 0}%` }} /></span>
          <span className="cp-bh-val">{p.text ?? p.valor}</span>
        </li>
      ))}
    </ul>
  )
}
