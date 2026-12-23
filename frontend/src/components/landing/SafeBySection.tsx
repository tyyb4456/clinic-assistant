import { useState } from 'react'
import { ClayIcon, DocumentIcon, LockIcon, NoPillIcon, SirenIcon } from './icons'
import { ProofChatCard } from './ProofChatCard'
import { SectionHeading } from './SectionHeading'
import { SECTION } from './site'

const COPY = {
  title: "It knows what it shouldn't answer.",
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
      className="scroll-mt-24 bg-clay-safe-to py-20 sm:py-24 lg:pb-44"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 sm:px-8 lg:grid-cols-[42fr_58fr] lg:gap-12">
        <div>
          <SectionHeading id="safety-title" title={COPY.title} />
          <ul className="mt-8 flex flex-col gap-5">
            {COPY.points.map((point, index) => (
              <li key={point} className="flex items-start gap-4">
                <ClayIcon tint={POINT_ICONS[index].tint} className="size-11">
                  {POINT_ICONS[index].icon}
                </ClayIcon>
                <p className="pt-2.5 leading-relaxed text-pretty text-clay-ink">{point}</p>
              </li>
            ))}
          </ul>
        </div>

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
    <div className="mix-blend-multiply dark:mix-blend-normal">
      <img {...IMAGE} loading="lazy" decoding="async" onError={() => setMissing(true)} className="edge-fade h-auto w-full" />
    </div>
  )
}
