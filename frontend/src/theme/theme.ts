import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'

/** Also read by the inline script in index.html, which sets the theme before the first paint. */
const STORAGE_KEY = 'theme'
const DARK_QUERY = '(prefers-color-scheme: dark)'
/** Browser chrome colour (mobile address bar) for each theme: the clay canvas. */
const THEME_COLOR: Record<Theme, string> = { light: '#f7f5ef', dark: '#0f1f1b' }

function stored(): Theme | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null // storage blocked (private mode, embedded browser)
  }
}

/** The patient's own choice if they made one, else their device setting. */
function resolve(): Theme {
  return stored() ?? (window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light')
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme])
}

const listeners = new Set<() => void>()
let current: Theme = typeof window === 'undefined' ? 'light' : resolve()

function set(theme: Theme) {
  current = theme
  apply(theme)
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  // Follow the device setting live, until the person picks a theme themselves
  const media = window.matchMedia(DARK_QUERY)
  const onSystem = () => {
    if (!stored()) set(resolve())
  }
  media.addEventListener('change', onSystem)
  return () => {
    listeners.delete(listener)
    media.removeEventListener('change', onSystem)
  }
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, () => current, () => 'light' as Theme)

  function toggle() {
    const next: Theme = current === 'dark' ? 'light' : 'dark'
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // not remembered across visits, but still switches now
    }
    set(next)
  }

  return { theme, toggle }
}
