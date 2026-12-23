import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { LockIcon } from './icons'
import { Spinner } from './PageSpinner'

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'

/** Clay buttons, as on the landing page: mint primary (same in both themes), raised cream secondary. */
const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-[linear-gradient(180deg,#c4ead8_0%,#93d3b8_100%)] font-bold text-[#123f33] shadow-clay-mint hover:brightness-[1.03] disabled:opacity-55 disabled:shadow-none',
  secondary:
    'bg-clay-surface text-clay-ink shadow-clay ring-1 ring-clay-cream-deep hover:shadow-clay-lg disabled:text-gray-400 disabled:shadow-none',
  danger: 'bg-clay-surface text-red-700 shadow-clay ring-1 ring-red-200 hover:bg-red-50 disabled:text-red-300 disabled:shadow-none',
  ghost: 'text-gray-700 hover:bg-gray-100 disabled:text-gray-400',
}

export function Button({
  variant = 'secondary',
  size = 'md',
  busy = false,
  className = '',
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md'; busy?: boolean }) {
  const sizes = size === 'sm' ? 'h-10 px-4 text-sm' : 'h-11 px-5 text-sm'
  return (
    <button
      type="button"
      disabled={disabled || busy}
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-semibold transition-[box-shadow,background-color,filter,transform] duration-150 ease-out not-disabled:active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clay-deep disabled:cursor-not-allowed ${sizes} ${VARIANTS[variant]} ${className}`}
      {...props}
    >
      {busy && <Spinner className="size-4 text-current" />}
      {children}
    </button>
  )
}

/** Text inputs and selects: one height, one corner, one focus ring. Add a width where it is not the full one. */
export const controlClass =
  'h-11 rounded-xl border border-gray-300 bg-clay-surface px-3 text-base font-normal text-gray-900 placeholder:text-gray-500 focus:border-chat-header focus:ring-2 focus:ring-chat-header/20 focus:outline-none disabled:bg-gray-50 disabled:text-gray-600 md:text-sm'

/** A list with nothing in it: what is missing and what to do about it. */
export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-5 py-10 sm:px-6">
      <p className="text-base font-bold text-clay-ink">{title}</p>
      {children && <p className="mt-1 max-w-prose text-sm leading-relaxed text-clay-muted">{children}</p>}
    </div>
  )
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[26px] leading-tight font-extrabold tracking-[-0.02em] text-clay-ink">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-clay-muted">{description}</p>}
      </div>
      {actions}
    </header>
  )
}

export function ErrorNotice({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      <span>{children}</span>
      {onRetry && (
        <Button size="sm" variant="danger" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

export function OwnerOnlyNotice({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <LockIcon className="mt-px size-4 shrink-0" />
      <span>{children}</span>
    </div>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-[24px] bg-clay-cream shadow-clay ${className}`}>{children}</section>
}
