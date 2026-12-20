import { m, useInView, useReducedMotion } from 'framer-motion'
import { useEffect, useId, useRef, useState } from 'react'
import { EASE_OUT } from './motion'

interface Props {
  /** horizontal: curved arcs between `count` evenly spaced badges. vertical: one straight drop. */
  orientation: 'horizontal' | 'vertical'
  count?: number
  /** Space kept clear around each badge centre (badge radius + a little air). */
  gap?: number
  delay?: number
  className?: string
}

const DOT = 'oklch(0.62 0.07 165)' // muted mint, reads on cream without competing with the text

/**
 * A dotted line with arrow heads that draws itself once it scrolls into view. The dots come from
 * stroke-dasharray, and Framer's pathLength also drives stroke-dasharray, so the draw runs on a
 * solid copy of the path inside a <mask> that reveals the dotted one.
 */
export function DottedConnector({ orientation, count = 3, gap = 30, delay = 0.3, className = '' }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const visible = useInView(ref, { once: true, amount: 0.5 })
  const reduce = useReducedMotion()
  const maskId = `dots-${useId().replace(/[^a-zA-Z0-9]/g, '')}`

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => {
      setSize({ w: entry.contentRect.width, h: entry.contentRect.height })
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const { d, arrows } = orientation === 'horizontal' ? horizontal(size.w, size.h, count, gap) : vertical(size.h, gap)
  const drawn = reduce || visible
  const duration = orientation === 'horizontal' ? 1.1 : 0.6

  return (
    <div ref={ref} className={`pointer-events-none ${className}`} aria-hidden="true">
      {d && (
        <svg width={Math.max(size.w, 1)} height={Math.max(size.h, 1)} className="overflow-visible">
          <defs>
            <mask id={maskId} maskUnits="userSpaceOnUse" x={-20} y={-60} width={size.w + 40} height={size.h + 120}>
              <m.path
                d={d}
                fill="none"
                stroke="white"
                strokeWidth={10}
                strokeLinecap="round"
                initial={{ pathLength: reduce ? 1 : 0 }}
                animate={{ pathLength: drawn ? 1 : 0 }}
                transition={{ duration: reduce ? 0 : duration, delay: reduce ? 0 : delay, ease: EASE_OUT }}
              />
            </mask>
          </defs>
          <path d={d} fill="none" stroke={DOT} strokeWidth={3} strokeLinecap="round" strokeDasharray="0 9" mask={`url(#${maskId})`} />
          {arrows.map((arrow) => (
            <m.path
              key={arrow}
              d={arrow}
              fill="none"
              stroke={DOT}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ opacity: reduce ? 1 : 0 }}
              animate={{ opacity: drawn ? 1 : 0 }}
              transition={{ duration: reduce ? 0 : 0.25, delay: reduce ? 0 : delay + duration * 0.85 }}
            />
          ))}
        </svg>
      )}
    </div>
  )
}

/** Chevron at (x, y) pointing along `angle` (radians). */
function arrowHead(x: number, y: number, angle: number, size = 7): string {
  const a1 = angle + Math.PI * 0.8
  const a2 = angle - Math.PI * 0.8
  return `M ${x + Math.cos(a1) * size} ${y + Math.sin(a1) * size} L ${x} ${y} L ${x + Math.cos(a2) * size} ${y + Math.sin(a2) * size}`
}

/** Arcs run through the vertical middle of the box: give it the badge's height, centred on it. */
function horizontal(width: number, height: number, count: number, gap: number) {
  if (width === 0 || count < 2) return { d: '', arrows: [] as string[] }
  const centers = Array.from({ length: count }, (_, i) => ((i + 0.5) / count) * width)
  const y = height / 2
  const lift = 18 // the arc's highest point sits this far above the badge line
  let d = ''
  const arrows: string[] = []
  for (let i = 0; i < count - 1; i++) {
    const x1 = centers[i] + gap
    const x2 = centers[i + 1] - gap
    const cx = (x1 + x2) / 2
    const cy = y - lift * 2
    d += `M ${x1} ${y} Q ${cx} ${cy} ${x2} ${y} `
    // The tangent at the end of a quadratic curve runs from the control point to the end point
    arrows.push(arrowHead(x2, y, Math.atan2(y - cy, x2 - cx)))
  }
  return { d: d.trim(), arrows }
}

function vertical(height: number, gap: number) {
  const end = height - gap * 0.4
  if (end <= 8) return { d: '', arrows: [] as string[] }
  return { d: `M 0 0 L 0 ${end}`, arrows: [arrowHead(0, end, Math.PI / 2, 6)] }
}
