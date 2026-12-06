import { botoVisible, posaEstetica, useEstetica } from '../tema'

// TEMA-NOU · Botó flotant per alternar l'estètica. Té estil propi (no depèn de cap dels dos temes).
export function AlternaTema() {
  const e = useEstetica()
  if (!botoVisible) return null
  const opcio = (v: 'actual' | 'nou' | 'vidre' | 'guia', text: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={e === v}
      onClick={() => posaEstetica(v)}
      style={{
        font: '600 13px/1 system-ui, sans-serif', padding: '9px 14px', borderRadius: 9999, border: 0, cursor: 'pointer',
        background: e === v ? '#fff' : 'transparent', color: e === v ? '#121417' : '#C9CDD3',
      }}
    >
      {text}
    </button>
  )
  return (
    <div
      role="radiogroup"
      aria-label="Estètica"
      className="no-imprimir bottom-[5rem] md:bottom-3"
      style={{
        position: 'fixed', right: 12, zIndex: 70, display: 'flex', gap: 2, padding: 3, borderRadius: 9999,
        background: '#121417', boxShadow: '0 4px 16px rgba(0,0,0,.28)',
      }}
    >
      {opcio('actual', 'Actual')}
      {opcio('nou', 'Nova')}
      {opcio('vidre', 'Vidre')}
      {opcio('guia', 'Guia')}
    </div>
  )
}
