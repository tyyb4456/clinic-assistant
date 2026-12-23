import { Scene3D } from '../three/Scene3D'
import { ClayButton } from './ClayButton'
import { SITE } from './site'

const COPY = {
  title: 'Not ready to book? Ask it something first.',
  subtitle: 'The demo runs on a fictional clinic, so you can ask about fees, timings or a fever.',
  button: 'Try the live demo',
}

/** For visitors who scrolled past the form: the demo, and the assistant looking over the edge to see who is there. */
export function FinalCTA() {
  return (
    <section aria-labelledby="cta-title" className="overflow-hidden bg-clay-mint">
      <div className="mx-auto grid max-w-7xl px-5 sm:px-8 md:grid-cols-[1fr_minmax(18rem,26rem)] md:gap-10">
        <div className="self-center pt-14 pb-10 md:py-20">
          <h2 id="cta-title" className="text-[clamp(1.75rem,3.2vw,2.5rem)] leading-[1.1] font-extrabold tracking-[-0.025em] text-balance text-clay-ink">
            {COPY.title}
          </h2>
          <p className="mt-3 max-w-xl text-[17px] leading-relaxed text-pretty text-clay-cta-text">{COPY.subtitle}</p>
          <ClayButton to={SITE.demoUrl} variant="ink" fullOnMobile className="mt-8">
            {COPY.button}
          </ClayButton>
        </div>
        {/* Sits on the section's bottom edge, which cuts it off like a counter */}
        <Scene3D scene="peek" label="" className="mx-auto aspect-[3.9/2.35] w-full max-w-xs self-end md:max-w-none" />
      </div>
    </section>
  )
}
