import { m, useReducedMotion } from 'framer-motion'
import { useState } from 'react'
import { Badge } from './Badge'
import { ClayButton } from './ClayButton'
import { CheckIcon } from './icons'
import { EASE_OUT, fadeUp, floatStyle, inView, stagger } from './motion'
import { PilotForm } from './PilotForm'
import { SECTION } from './site'

const COPY = {
  badge: 'Pilot program',
  title: 'Try it on your own clinic, free.',
  subtitle: 'We set up your assistant with your real documents. You see how it answers before you commit.',
  card: {
    title: 'Free 14-day pilot',
    checklist: ['We set it up for you', 'English + Urdu support', 'Sources on every answer', 'Safe handoff to your staff'],
    button: 'Book a free pilot',
    note: 'No credit card. No long contract.',
  },
}

const IMAGE = {
  src: '/pilot.webp',
  alt: 'The assistant mascot holding a gift box, with a calendar, a clock and a handshake floating around it',
  width: 640,
  height: 620,
}

const tick = {
  hidden: { opacity: 0, scale: 0.6 },
  show: { opacity: 1, scale: 1, transition: { type: 'spring', duration: 0.45, bounce: 0.4 } },
} as const

/**
 * Mobile order: text, card, illustration (smaller), form.
 * lg: illustration on the left across two rows, text and card on the right, form full width below.
 */
export function Pilot() {
  const reduce = useReducedMotion()

  return (
    <section
      id={SECTION.pilot}
      aria-labelledby="pilot-title"
      className="scroll-mt-28 bg-[linear-gradient(180deg,var(--color-clay-canvas-alt)_0%,var(--color-clay-canvas)_100%)] py-24 sm:py-32"
    >
      <div className="mx-auto grid max-w-7xl gap-10 px-5 sm:px-8 lg:grid-cols-2 lg:gap-x-16 lg:gap-y-10">
        <m.div {...inView} variants={stagger(0.1)} className="lg:col-start-2 lg:row-start-1 lg:self-end">
          <m.div variants={fadeUp}>
            <Badge>{COPY.badge}</Badge>
          </m.div>
          <m.h2
            id="pilot-title"
            variants={fadeUp}
            className="mt-5 text-[clamp(2rem,4.2vw,3.1rem)] leading-[1.06] font-extrabold tracking-[-0.03em] text-balance text-clay-ink"
          >
            {COPY.title}
          </m.h2>
          <m.p variants={fadeUp} className="mt-4 max-w-lg text-[17px] leading-relaxed text-pretty text-clay-muted sm:text-lg">
            {COPY.subtitle}
          </m.p>
        </m.div>

        <m.div
          {...inView}
          variants={fadeUp}
          whileHover={reduce ? undefined : { y: -4, transition: { duration: 0.2, ease: EASE_OUT } }}
          className="rounded-[32px] bg-clay-cream p-7 shadow-clay-lg transition-shadow duration-200 hover:shadow-clay-xl sm:p-9 lg:col-start-2 lg:row-start-2 lg:self-start"
        >
          <h3 className="text-2xl font-extrabold tracking-[-0.02em] text-clay-ink">{COPY.card.title}</h3>
          <m.ul {...inView} variants={stagger(0.12, 0.2)} className="mt-6 flex flex-col gap-3.5">
            {COPY.card.checklist.map((item) => (
              <li key={item} className="flex items-center gap-3 text-[17px] text-clay-ink">
                <m.span
                  variants={tick}
                  className="grid size-7 shrink-0 place-items-center rounded-full bg-clay-mint text-clay-deep shadow-clay"
                  aria-hidden="true"
                >
                  <CheckIcon className="size-3.5" />
                </m.span>
                {item}
              </li>
            ))}
          </m.ul>
          <div className="mt-8">
            <ClayButton href={`#${SECTION.pilotForm}`} fullOnMobile>
              {COPY.card.button}
            </ClayButton>
          </div>
          <p className="mt-4 text-sm text-clay-muted">{COPY.card.note}</p>
        </m.div>

        <div className="mx-auto w-full max-w-xs sm:max-w-sm lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:max-w-none lg:self-center">
          <Illustration />
        </div>

        <div className="mx-auto w-full max-w-3xl lg:col-span-2 lg:mt-10">
          <PilotForm />
        </div>
      </div>
    </section>
  )
}

function Illustration() {
  const [missing, setMissing] = useState(false)
  if (missing) {
    return <div className="aspect-[640/620] w-full rounded-[32px] bg-clay-peach/50 shadow-clay" aria-hidden="true" />
  }
  return (
    <div className="clay-float" style={floatStyle(6, 0.5, -10)}>
      <img {...IMAGE} loading="lazy" decoding="async" onError={() => setMissing(true)} className="edge-fade h-auto w-full" />
    </div>
  )
}
