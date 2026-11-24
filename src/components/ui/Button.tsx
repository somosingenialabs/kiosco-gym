import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'
import { Spinner } from './Spinner'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline'
type Size = 'md' | 'lg' | 'xl' | 'icon'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-volt text-volt-ink hover:brightness-90 active:brightness-80 disabled:bg-panel-3 disabled:text-muted',
  secondary: 'bg-panel-3 text-fg hover:bg-line active:bg-line disabled:opacity-50',
  outline: 'border-2 border-line text-fg hover:border-volt hover:text-volt disabled:opacity-50',
  ghost: 'text-fg hover:bg-panel-2 active:bg-panel-3 disabled:opacity-50',
  danger: 'bg-danger text-ink hover:brightness-95 active:brightness-90 disabled:opacity-50',
}

const SIZES: Record<Size, string> = {
  md: 'min-h-touch px-5 text-sm',
  lg: 'min-h-14 px-7 text-base',
  xl: 'min-h-16 px-9 text-lg',
  icon: 'size-touch',
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  size?: Size
  loading?: boolean
}

export function Button({ variant = 'secondary', size = 'md', loading, className, children, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex select-none items-center justify-center gap-2 rounded-full font-semibold uppercase tracking-[0.12em] transition-[transform,background-color,filter] duration-100 active:scale-[0.97] disabled:cursor-not-allowed disabled:active:scale-100',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner /> : null}
      {children}
    </button>
  )
}
