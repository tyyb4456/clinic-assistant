import { m } from 'framer-motion'
import { ClayButton } from './ClayButton'
import { fadeUp, inView, stagger } from './motion'
import { SECTION, SITE } from './site'

const COPY = {
  title: 'Give your front desk a break.',
  subtitle: 'See it answer questions from your own documents.',
  primary: 'Try the live demo',
  secondary: 'Book a free pilot',
}

export function FinalCTA() {
  return (
    <section aria-labelledby="cta-title" className="bg-clay-canvas px-5 pb-24 sm:px-8 sm:pb-32">
      <m.div
        {...inView}
        variants={stagger(0.1)}
        className="mx-auto max-w-6xl rounded-[40px] bg-[linear-gradient(135deg,var(--color-clay-cta-from)_0%,var(--color-clay-cta-to)_100%)] px-6 py-16 text-center shadow-clay-xl sm:px-12 sm:py-20"
      >
        <m.h2
          id="cta-title"
          variants={fadeUp}
          className="text-[clamp(2rem,4.6vw,3.4rem)] leading-[1.05] font-extrabold tracking-[-0.03em] text-balance text-clay-ink"
        >
          {COPY.title}
        </m.h2>
        <m.p variants={fadeUp} className="mx-auto mt-4 max-w-lg text-[17px] leading-relaxed text-clay-cta-text sm:text-lg">
          {COPY.subtitle}
        </m.p>
        <m.div variants={fadeUp} className="mx-auto mt-9 flex max-w-sm flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
          <ClayButton to={SITE.demoUrl} variant="secondary" fullOnMobile>
            {COPY.primary}
          </ClayButton>
          <ClayButton href={`#${SECTION.pilotForm}`} variant="ink" fullOnMobile>
            {COPY.secondary}
          </ClayButton>
        </m.div>
      </m.div>
    </section>
  )
}
