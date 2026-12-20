import { useEffect, useState } from 'react'

/**
 * The id of the section under a line 35% down the viewport: the last section whose top has
 * crossed it. null above the first one (the hero). Sections after the last tracked one (CTA,
 * footer) keep the last id highlighted.
 */
export function useScrollSpy(ids: readonly string[], offset = 0.35): string | null {
  const [active, setActive] = useState<string | null>(null)
  const key = ids.join('|')

  useEffect(() => {
    let frame = 0
    function measure() {
      frame = 0
      const line = window.innerHeight * offset
      let current: string | null = null
      for (const id of key.split('|')) {
        const element = document.getElementById(id)
        if (element && element.getBoundingClientRect().top <= line) current = id
      }
      setActive(current)
    }
    function onScroll() {
      if (!frame) frame = requestAnimationFrame(measure)
    }
    measure()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [key, offset])

  return active
}

/**
 * Scroll state for the navbar: `scrolled` past 24px, and `hidden` while scrolling down
 * (shown again on any scroll up, and always near the top).
 */
export function useScrollDirection(threshold = 24) {
  const [state, setState] = useState(() => ({ scrolled: window.scrollY > threshold, hidden: false }))

  useEffect(() => {
    let lastY = window.scrollY
    let frame = 0
    function measure() {
      frame = 0
      const y = window.scrollY
      const delta = y - lastY
      if (Math.abs(delta) < 6) return // ignore jitter and tiny trackpad moves
      lastY = y
      setState({ scrolled: y > threshold, hidden: delta > 0 && y > 160 })
    }
    function onScroll() {
      if (!frame) frame = requestAnimationFrame(measure)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
    }
  }, [threshold])

  return state
}
