import { useId, type CSSProperties } from 'react'
import { ca } from '../i18n/ca'
import { PALETA, type Categoria, type Color } from '../formador/paleta'
import { Icona } from './Icona'

/** Tria de color limitada a la gamma de la categoria; cada mostra porta el nom (l'estat mai només per color). */
export function SelectorColor({ categoria, valor, onCanvi }: { categoria: Categoria; valor: Color | null; onCanvi: (c: Color | null) => void }) {
  const nom = useId()
  const t = ca.calendari
  const opcions: { v: Color | null; text: string; hex?: string }[] = [
    { v: null, text: t.colorDefecte },
    ...PALETA[categoria].map((c) => ({ v: c.clau as Color | null, text: t.colors[c.clau], hex: c.hex })),
  ]
  return (
    <fieldset>
      <legend className="mb-1 text-[15px] font-semibold">{t.color} <span className="font-normal text-text2">· {t.categories[categoria]}</span></legend>
      <div className="flex flex-wrap gap-2">
        {opcions.map((o) => {
          const on = valor === o.v
          return (
            <label key={o.v ?? 'defecte'} className={`cp-mostra-color ${on ? 'is-actiu' : ''}`} style={o.hex ? ({ '--col': o.hex } as CSSProperties) : undefined}>
              <input type="radio" name={nom} className="sr-only" checked={on} onChange={() => onCanvi(o.v)} />
              <span className="cp-mostra-punt" aria-hidden="true">{on && !o.hex ? <Icona nom="ok" className="h-3 w-3" /> : null}</span>
              {o.text}
              {on ? <Icona nom="ok" className="ml-auto h-4 w-4" /> : null}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
