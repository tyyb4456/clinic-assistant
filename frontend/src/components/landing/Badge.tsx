import type { ReactNode } from 'react'

/** The small pill that names a section. */
export function Badge({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full bg-clay-cream px-3.5 py-1.5 text-sm font-bold text-clay-deep shadow-clay ${className}`}
    >
      <span className="size-2 rounded-full bg-clay-mint-strong" aria-hidden="true" />
      {children}
    </span>
  )
}
