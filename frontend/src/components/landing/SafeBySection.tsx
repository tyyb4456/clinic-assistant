import { m } from 'framer-motion'
import { useState } from 'react'
import { Badge } from './Badge'
import { DocumentIcon, LockIcon, NoPillIcon, SirenIcon } from './icons'
import { fadeUp, floatStyle, inView, stagger } from './motion'
import { ProofChatCard } from './ProofChatCard'
import { SafetyPoint } from './SafetyPoint'
import { SECTION } from './site'

const COPY = {
  badge: 'Safe by design',
  title: "It knows what it shouldn't answer.",
  subtitle: 'Built for healthcare, so it stays inside the lines.',
  points: [
    'No diagnosis or medicine advice. Patients are told to ask your staff, and your team gets an email.',
    'Emergencies point patients to urgent care immediately.',
    "Answers come only from your documents. If they don't cover it, it says so.",
    'No name or login needed. Chats are anonymous; messages are saved so the chat and your question log work.',
  ],
}

const POINT_ICONS = [
  { icon: <NoPillIcon />, tint: 'peach' },
  { icon: <SirenIcon />, tint: 'peach' },
  { icon: <DocumentIcon />, tint: 'sky' },
  { icon: <LockIcon />, tint: 'mint' },
] as const

const IMAGE = {
  src: '/safe.webp',
  alt: 'The assistant mascot with a shield passing a medicine question on to a smiling staff member at the front desk',
  width: 760,
  height: 460,
}

export function SafeBySection() {
  return (
    <section
      id={SECTION.safety}
      aria-labelledby="safety-title"
      className="scroll-mt-28 bg-[linear-gradient(180deg,var(--color-clay-safe-from)_0%,var(--color-clay-safe-to)_100%)] py-24 sm:py-32 lg:pb-44"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 sm:px-8 lg:grid-cols-[42fr_58fr] lg:gap-12">
        <m.div {...inView} variants={stagger(0.1)}>
          <m.div variants={fadeUp}>
            <Badge>{COPY.badge}</Badge>
          </m.div>
          <m.h2
            id="safety-title"
            variants={fadeUp}
            className="mt-5 text-[clamp(2rem,4.2vw,3.1rem)] leading-[1.06] font-extrabold tracking-[-0.03em] text-balance text-clay-ink"
          >
            {COPY.title}
          </m.h2>
          <m.p variants={fadeUp} className="mt-4 text-[17px] leading-relaxed text-clay-muted sm:text-lg">
            {COPY.subtitle}
          </m.p>
          <m.ul variants={stagger(0.1)} className="mt-9 flex flex-col gap-5">
            {COPY.points.map((point, index) => (
              <SafetyPoint key={point} icon={POINT_ICONS[index].icon} tint={POINT_ICONS[index].tint}>
                {point}
              </SafetyPoint>
            ))}
          </m.ul>
        </m.div>

        {/* Mobile: illustration, then the card below it. lg: the card overlaps the illustration's bottom-left corner. */}
        <div className="relative">
          <Illustration />
          <ProofChatCard className="mx-auto mt-8 w-full max-w-sm lg:absolute lg:-bottom-36 lg:-left-6 lg:mt-0 lg:w-[340px]" />
        </div>
      </div>
    </section>
  )
}

function Illustration() {
  const [missing, setMissing] = useState(false)
  if (missing) {
    return <div className="aspect-[760/460] w-full rounded-[32px] bg-clay-mint/60 shadow-clay" aria-hidden="true" />
  }
  return (
    // multiply: the art's cream backdrop melts into the mint section instead of showing as a pale box
    <div className="clay-float mix-blend-multiply dark:mix-blend-normal" style={floatStyle(6, 0.2, -10)}>
      <img {...IMAGE} loading="lazy" decoding="async" onError={() => setMissing(true)} className="edge-fade h-auto w-full" />
    </div>
  )
}
