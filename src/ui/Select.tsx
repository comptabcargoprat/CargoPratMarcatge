import { useId, type ReactNode, type SelectHTMLAttributes } from 'react'

type Props = SelectHTMLAttributes<HTMLSelectElement> & { etiqueta?: string; ajuda?: string; children: ReactNode }

/** Desplegable natiu: a iOS/Android obre la seva roda de selecció i mai es surt del marc. */
export function Select({ etiqueta, ajuda, className = '', children, ...rest }: Props) {
  const id = useId()
  return (
    <div className={`min-w-0 ${className}`}>
      {etiqueta ? <label htmlFor={id} className="mb-1 block text-[15px] font-semibold">{etiqueta}</label> : null}
      <select id={id} className="camp-select min-h-11 w-full min-w-0 max-w-full rounded-xl border border-vora bg-fons px-3 text-[16px] text-text" {...rest}>
        {children}
      </select>
      {ajuda ? <p className="mt-1 text-[13px] text-text2">{ajuda}</p> : null}
    </div>
  )
}
