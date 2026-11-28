import { useId, type InputHTMLAttributes } from 'react'

type Props = InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; ajuda?: string; error?: string }

export function Field({ etiqueta, ajuda, error, className = '', ...rest }: Props) {
  const id = useId()
  const descr = error ? `${id}-e` : ajuda ? `${id}-a` : undefined
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="mb-1 block text-[15px] font-semibold">{etiqueta}</label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={descr}
        className={`min-h-11 w-full rounded-xl border bg-fons px-3 text-[16px] text-text placeholder:text-text2 ${error ? 'border-er-vora' : 'border-vora'}`}
        {...rest}
      />
      {error ? (
        <p id={`${id}-e`} className="mt-1 text-[13px] font-semibold text-er-fg">{error}</p>
      ) : ajuda ? (
        <p id={`${id}-a`} className="mt-1 text-[13px] text-text2">{ajuda}</p>
      ) : null}
    </div>
  )
}
