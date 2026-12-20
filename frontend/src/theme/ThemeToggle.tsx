import type { ReactNode } from 'react'
import { useTheme } from './theme'

/**
 * Clay button that switches light/dark. The sun and moon cross-fade with a small turn so the
 * change reads as one object flipping; the page colours themselves switch instantly.
 */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggle } = useTheme()
  const dark = theme === 'dark'
  const label = dark ? 'Switch to light theme' : 'Switch to dark theme'

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className={`relative grid size-11 shrink-0 place-items-center rounded-full bg-clay-cream text-clay-ink shadow-clay transition-shadow duration-200 hover:shadow-clay-lg active:shadow-none ${className}`}
    >
      <Icon visible={!dark}>
        {/* Sun: shown in light mode */}
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
      </Icon>
      <Icon visible={dark}>
        {/* Moon: shown in dark mode */}
        <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
      </Icon>
    </button>
  )
}

function Icon({ visible, children }: { visible: boolean; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`absolute size-5 transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none ${
        visible ? 'scale-100 rotate-0 opacity-100' : 'scale-75 -rotate-45 opacity-0'
      }`}
    >
      {children}
    </svg>
  )
}
