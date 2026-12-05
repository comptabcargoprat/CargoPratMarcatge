import { useId } from 'react'
import { ca } from '../i18n/ca'
import { Glif } from './Icona'
import { CLASSES_TO, COLORS, type Color } from '../formador/calTipus'

/** Tria de color amb mostres que també porten text (l'estat mai només per color). */
export function SelectorColor({ valor, onCanvi }: { valor: Color | null; onCanvi: (c: Color | null) => void }) {
  const nom = useId()
  const t = ca.calendari
  const opcions: { v: Color | null; text: string; classe: string }[] = [
    { v: null, text: t.colorDefecte, classe: 'border-vora bg-fons text-text' },
    ...COLORS.map((c) => ({ v: c as Color | null, text: t.colors[c], classe: CLASSES_TO[c] })),
  ]
  return (
    <fieldset>
      <legend className="mb-1 text-[15px] font-semibold">{t.color}</legend>
      <div className="flex flex-wrap gap-2">
        {opcions.map((o) => {
          const on = valor === o.v
          return (
            <label key={o.v ?? 'defecte'} className={`flex min-h-11 cursor-pointer items-center gap-1 rounded-xl border px-3 text-[15px] font-semibold ${o.classe} ${on ? 'ring-2 ring-primari ring-offset-2 ring-offset-fons' : ''}`}>
              <input type="radio" name={nom} className="sr-only" checked={on} onChange={() => onCanvi(o.v)} />
              <span aria-hidden="true">{on ? <Glif nom="ok" glif="✓ " className="inline h-4 w-4" /> : ''}</span>
              {o.text}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
