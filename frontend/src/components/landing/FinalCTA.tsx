import { ClayButton } from './ClayButton'
import { SITE } from './site'

const COPY = {
  title: 'Not ready to book? Ask it something first.',
  subtitle: 'The demo runs on a fictional clinic, so you can ask about fees, timings or a fever.',
  button: 'Try the live demo',
}

/** For visitors who scrolled past the form: the demo, and nothing else. */
export function FinalCTA() {
  return (
    <section aria-labelledby="cta-title" className="bg-clay-mint">
      <div className="mx-auto flex max-w-7xl flex-col items-start gap-7 px-5 py-14 sm:px-8 md:flex-row md:items-center md:justify-between md:gap-12 md:py-16">
        <div>
          <h2 id="cta-title" className="text-[clamp(1.75rem,3.2vw,2.5rem)] leading-[1.1] font-extrabold tracking-[-0.025em] text-balance text-clay-ink">
            {COPY.title}
          </h2>
          <p className="mt-3 max-w-xl text-[17px] leading-relaxed text-pretty text-clay-cta-text">{COPY.subtitle}</p>
        </div>
        <ClayButton to={SITE.demoUrl} variant="ink" fullOnMobile className="shrink-0">
          {COPY.button}
        </ClayButton>
      </div>
    </section>
  )
}
