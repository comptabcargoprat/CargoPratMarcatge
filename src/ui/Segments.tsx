// TEMA-NOU · Barra segmentada fina (només a la nova estètica): el blau de marca és el protagonista.
export type Segment = { valor: number; etiqueta: string; to: 'marca' | 'gris' | 'buit' }

export function Segments({ segments, className = '' }: { segments: Segment[]; className?: string }) {
  const total = segments.reduce((n, s) => n + s.valor, 0)
  if (total === 0) return null
  return (
    <div role="img" aria-label={segments.map((s) => `${s.etiqueta}: ${s.valor}`).join(', ')} className={`segments ${className}`}>
      {segments.filter((s) => s.valor > 0).map((s) => (
        <span key={s.etiqueta} data-to={s.to} style={{ flexGrow: s.valor }} />
      ))}
    </div>
  )
}
