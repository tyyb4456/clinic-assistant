import { m } from 'framer-motion'
import { useState } from 'react'
import { ClayButton } from './ClayButton'
import { HeroVisual } from './HeroVisual'
import { PlayIcon } from './icons'
import { fadeUp, stagger } from './motion'
import { SampleAnswer } from './SampleAnswer'
import { SITE } from './site'
import { VideoModal } from './VideoModal'

const COPY = {
  title: "Your clinic's front desk, answering 24/7.",
  subtitle:
    'Upload your fees, timings and policies. Patients get instant, accurate answers with sources, in English and Urdu. Medical questions are left to your staff.',
  primary: 'Try the live demo',
  secondary: 'Watch 60-sec video',
} as const

export function Hero() {
  const [videoOpen, setVideoOpen] = useState(false)

  return (
    <section
      aria-labelledby="hero-title"
      className="relative overflow-hidden bg-clay-canvas bg-[radial-gradient(48%_55%_at_76%_46%,var(--color-clay-glow-mint),transparent_75%)]"
    >
      {/* pt clears the floating navbar */}
      <div className="mx-auto grid min-h-dvh max-w-7xl items-center gap-8 px-5 pt-28 pb-12 sm:px-8 lg:grid-cols-[46fr_54fr] lg:gap-10 lg:pt-24 lg:pb-16">
        <m.div initial="hidden" animate="show" variants={stagger(0.1, 0.05)} className="max-w-xl">
          <m.h1
            id="hero-title"
            variants={fadeUp}
            className="text-[clamp(2.75rem,5.8vw,4.5rem)] leading-[1.04] font-bold tracking-[-0.02em] text-balance text-clay-ink"
          >
            {COPY.title}
          </m.h1>

          <m.p variants={fadeUp} className="mt-5 max-w-lg text-[17px] leading-relaxed text-pretty text-clay-muted sm:text-[19px]">
            {COPY.subtitle}
          </m.p>

          <m.div variants={fadeUp} className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <ClayButton to={SITE.demoUrl} variant="glass" fullOnMobile>
              {COPY.primary}
            </ClayButton>
            {SITE.demoVideo && (
              <ClayButton variant="secondary" onClick={() => setVideoOpen(true)} fullOnMobile>
                <span className="grid size-6 place-items-center rounded-full bg-clay-mint text-clay-deep" aria-hidden="true">
                  <PlayIcon className="size-3" />
                </span>
                {COPY.secondary}
              </ClayButton>
            )}
          </m.div>

          <m.div variants={fadeUp} className="mt-10">
            <SampleAnswer />
          </m.div>
        </m.div>

        {/* Not faded in: it is the largest thing on screen, so it should paint as soon as it loads */}
        <div className="mx-auto w-full max-w-md sm:max-w-lg lg:max-w-none">
          <HeroVisual />
        </div>
      </div>

      <VideoModal open={videoOpen} onClose={() => setVideoOpen(false)} />
    </section>
  )
}
