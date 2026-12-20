import { m } from 'framer-motion'
import { Badge } from './Badge'
import { fadeUp, inView, stagger } from './motion'

/** Badge, h2 and subtext; fades up once when it scrolls into view. */
export function SectionHeading({
  id,
  badge,
  title,
  subtitle,
  align = 'center',
}: {
  id: string // for aria-labelledby on the section
  badge: string
  title: string
  subtitle: string
  align?: 'center' | 'left'
}) {
  const centered = align === 'center'
  return (
    <m.div {...inView} variants={stagger(0.1)} className={centered ? 'mx-auto max-w-2xl text-center' : 'max-w-xl'}>
      <m.div variants={fadeUp}>
        <Badge>{badge}</Badge>
      </m.div>
      <m.h2
        id={id}
        variants={fadeUp}
        className="mt-5 text-[clamp(2rem,4.2vw,3.1rem)] leading-[1.06] font-extrabold tracking-[-0.03em] text-balance text-clay-ink"
      >
        {title}
      </m.h2>
      <m.p variants={fadeUp} className="mt-4 text-[17px] leading-relaxed text-pretty text-clay-muted sm:text-lg">
        {subtitle}
      </m.p>
    </m.div>
  )
}
