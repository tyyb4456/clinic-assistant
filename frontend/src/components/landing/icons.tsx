import type { ReactNode } from 'react'
import type { Tint } from './site'

const TINT_CLASS: Record<Tint, string> = {
  mint: 'bg-clay-mint text-clay-deep',
  sky: 'bg-clay-sky text-clay-on-sky',
  peach: 'bg-clay-peach text-clay-on-peach',
}

/** A small raised clay circle holding a line icon. Decorative: the text next to it says the same thing. */
export function ClayIcon({ tint, children, className = 'size-10' }: { tint: Tint; children: ReactNode; className?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-full shadow-clay ${TINT_CLASS[tint]} ${className}`} aria-hidden="true">
      {children}
    </span>
  )
}

function Svg({ children, className = 'size-5' }: { children: ReactNode; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

type IconProps = { className?: string }

export const PlayIcon = ({ className }: IconProps) => (
  <svg viewBox="0 0 24 24" className={className ?? 'size-4'} aria-hidden="true">
    <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" fill="currentColor" />
  </svg>
)

export const LockIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="5" y="11" width="14" height="9" rx="2.5" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </Svg>
)

export const DocumentIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5M9 13h6M9 17h4" />
  </Svg>
)

export const HandoffIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M3 20a6 6 0 0 1 12 0M16 11h5m-2-2 2 2-2 2" />
  </Svg>
)

export const NoPillIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7ZM8.5 8.5l7 7" />
  </Svg>
)

export const SirenIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 18v-6a5 5 0 0 1 10 0v6M5 21h14M12 3v1M4.2 6.2l.8.8M19.8 6.2l-.8.8" />
  </Svg>
)

export const CheckIcon = ({ className }: IconProps) => (
  <Svg className={className ?? 'size-4'}>
    <path d="m5 12.5 4.5 4.5L19 7.5" strokeWidth="2.6" />
  </Svg>
)

export const ReplayIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
  </Svg>
)

export const MenuIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </Svg>
)

export const CloseIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
)

export const MailIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="5" width="18" height="14" rx="2.5" />
    <path d="m4 7 8 6 8-6" />
  </Svg>
)

export const ChatIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12Z" />
  </Svg>
)
