import type { CSSProperties } from 'react'
import type { Transition, Variants } from 'framer-motion'

/** Strong ease-out, the same curve as --ease-out-strong in index.css. */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const

/** The hero's entrance, the only one on the page. Sections below it are simply there. */
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE_OUT } },
}

export function stagger(seconds: number, delayChildren = 0): Variants {
  return { hidden: {}, show: { transition: { staggerChildren: seconds, delayChildren } } }
}

/** Clay press: a quick dip on tap, a small lift on hover. */
export const press: Transition = { duration: 0.15, ease: EASE_OUT }

/** Inline style for the CSS float loop (.clay-float): duration and delay in seconds, travel in px. */
export function floatStyle(duration: number, delay = 0, travel = -10): CSSProperties {
  return {
    '--float-duration': `${duration}s`,
    '--float-delay': `${delay}s`,
    '--float-y': `${travel}px`,
  } as CSSProperties
}
