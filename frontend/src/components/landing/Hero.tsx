import { m } from 'framer-motion'
import { useState } from 'react'
import { Badge } from './Badge'
import { ClayButton } from './ClayButton'
import { HeroVisual } from './HeroVisual'
import { DocumentIcon, HandoffIcon, LockIcon, PlayIcon } from './icons'
import { fadeUp, stagger } from './motion'
import { SITE } from './site'
import { TrustItem } from './TrustItem'
import { VideoModal } from './VideoModal'

const COPY = {
  badge: 'Built for clinics',
  title: "Your clinic's front desk, answering 24/7.",
  subtitle:
    'Upload your fees, timings and policies. Patients get instant, accurate answers with sources, in English and Urdu. Medical questions go straight to your staff.',
  primary: 'Try the live demo',
  secondary: 'Watch 60-sec video',
  trust: ['No patient data stored', 'Answers only from your documents', 'Safe handoff to staff'],
} as const

const TRUST_ICONS = [<LockIcon key="lock" className="size-4" />, <DocumentIcon key="doc" className="size-4" />, <HandoffIcon key="handoff" className="size-4" />]
const TRUST_TINTS = ['mint', 'sky', 'peach'] as const

export function Hero() {
  const [videoOpen, setVideoOpen] = useState(false)

  return (
    <section
      aria-labelledby="hero-title"
      className="relative overflow-hidden bg-clay-canvas bg-[radial-gradient(60%_55%_at_85%_35%,var(--color-clay-glow-mint),transparent_70%),radial-gradient(45%_45%_at_10%_90%,var(--color-clay-glow-sky),transparent_70%)]"
    >
      {/* pt clears the floating navbar */}
      <div className="mx-auto grid min-h-dvh max-w-7xl items-center gap-8 px-5 pt-28 pb-14 sm:px-8 lg:grid-cols-[45fr_55fr] lg:gap-6 lg:pt-24 lg:pb-16">
        <m.div initial="hidden" animate="show" variants={stagger(0.1, 0.05)} className="max-w-xl">
          <m.div variants={fadeUp}>
            <Badge>{COPY.badge}</Badge>
          </m.div>

          <m.h1
            id="hero-title"
            variants={fadeUp}
            className="mt-6 text-[clamp(2.6rem,5.4vw,4.1rem)] leading-[1.02] font-extrabold tracking-[-0.035em] text-balance text-clay-ink"
          >
            {COPY.title}
          </m.h1>

          <m.p variants={fadeUp} className="mt-5 max-w-[34rem] text-[17px] leading-relaxed text-pretty text-clay-muted sm:text-lg">
            {COPY.subtitle}
          </m.p>

          <m.div variants={fadeUp} className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <ClayButton to={SITE.demoUrl} fullOnMobile>
              {COPY.primary}
            </ClayButton>
            <ClayButton variant="secondary" onClick={() => setVideoOpen(true)} fullOnMobile>
              <span className="grid size-6 place-items-center rounded-full bg-clay-mint text-clay-deep" aria-hidden="true">
                <PlayIcon className="size-3" />
              </span>
              {COPY.secondary}
            </ClayButton>
          </m.div>

          <m.ul variants={fadeUp} className="mt-9 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-x-6">
            {COPY.trust.map((label, index) => (
              <TrustItem key={label} icon={TRUST_ICONS[index]} tint={TRUST_TINTS[index]}>
                {label}
              </TrustItem>
            ))}
          </m.ul>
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
