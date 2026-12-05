import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Spinner } from './Spinner'

type Variant = 'primari' | 'secundari' | 'perill' | 'fantasma'
type Mida = 'petit' | 'normal' | 'gran'

const VARIANTS: Record<Variant, string> = {
  primari: 'bg-primari text-white hover:bg-primari-fort border border-transparent',
  secundari: 'bg-targeta text-text border border-vora hover:bg-elevat',
  perill: 'bg-er-bg text-er-fg border border-er-vora hover:brightness-95',
  fantasma: 'bg-transparent text-enllac border border-transparent hover:bg-elevat',
}
const MIDES: Record<Mida, string> = {
  petit: 'min-h-9 px-3 text-[14px]', // accions dins de taules
  normal: 'min-h-11 px-4 text-[15px]', // ≥ 44 px
  gran: 'min-h-14 px-6 text-lg w-full', // botó de marcar ≥ 56 px
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  mida?: Mida
  carregant?: boolean
  children: ReactNode
}

export function Button({ variant = 'primari', mida = 'normal', carregant, disabled, className = '', children, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled || carregant}
      aria-busy={carregant || undefined}
      data-ui="button" data-variant={variant} data-mida={mida}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${VARIANTS[variant]} ${MIDES[mida]} ${className}`}
      {...rest}
    >
      {carregant ? <Spinner etiqueta="" /> : null}
      {children}
    </button>
  )
}
