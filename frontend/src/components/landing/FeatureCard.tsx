import { m, useReducedMotion, type Variants } from 'framer-motion'
import { useState } from 'react'
import type { Tint } from './site'
import { EASE_OUT, floatStyle } from './motion'

export interface Feature {
  icon: string
  title: string
  text: string
}

const TINT_BG: Record<Tint, string> = {
  mint: 'bg-clay-mint',
  sky: 'bg-clay-sky',
  peach: 'bg-clay-peach',
}

const card: Variants = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE_OUT } },
  hover: { y: -8, transition: { duration: 0.2, ease: EASE_OUT } },
}

const iconTilt: Variants = {
  show: { rotate: 0, scale: 1 },
  hover: { rotate: -6, scale: 1.08, transition: { type: 'spring', duration: 0.4, bounce: 0.35 } },
}

/** Mobile: icon left, text right. sm and up: icon on top. `index` sets the tint and the float timing. */
export function FeatureCard({ feature, index, tint, showIcon }: { feature: Feature; index: number; tint: Tint; showIcon: boolean }) {
  const reduce = useReducedMotion()
  const [missing, setMissing] = useState(false)

  return (
    <m.li
      variants={card}
      whileHover={reduce ? undefined : 'hover'}
      className="flex h-full items-start gap-4 rounded-[30px] bg-clay-cream p-5 shadow-clay transition-shadow duration-200 hover:shadow-clay-xl sm:flex-col sm:gap-0 sm:p-7"
    >
      {showIcon && (
        <m.div
          variants={reduce ? undefined : iconTilt}
          className={`grid size-[72px] shrink-0 place-items-center rounded-[22px] shadow-clay sm:size-24 sm:rounded-[28px] ${TINT_BG[tint]}`}
        >
          {missing ? (
            // Placeholder that keeps the card's shape if an icon file is missing
            <span className="text-xl font-extrabold text-clay-ink/70" aria-hidden="true">
              {index + 1}
            </span>
          ) : (
            <img
              src={feature.icon}
              alt=""
              width={256}
              height={256}
              loading="lazy"
              decoding="async"
              onError={() => setMissing(true)}
              className="clay-float size-[94%] select-none"
              style={floatStyle(4.5 + (index % 3) * 0.8, index * 0.55, -5)}
              draggable={false}
            />
          )}
        </m.div>
      )}
      <div className={showIcon ? 'sm:mt-6' : ''}>
        <h3 className="text-lg font-extrabold tracking-[-0.01em] text-clay-ink sm:text-xl">{feature.title}</h3>
        <p className="mt-1.5 leading-relaxed text-pretty text-clay-muted sm:mt-2">{feature.text}</p>
      </div>
    </m.li>
  )
}
