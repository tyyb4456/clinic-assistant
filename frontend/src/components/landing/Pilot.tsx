import { useState } from 'react'
import { CheckIcon } from './icons'
import { PilotForm } from './PilotForm'
import { SectionHeading } from './SectionHeading'
import { SECTION } from './site'

const COPY = {
  title: 'Try it on your own clinic, free for 14 days.',
  subtitle: 'We set up your assistant with your real documents. You see how it answers before you commit.',
  checklist: ['English and Urdu support', 'Sources on every answer', 'Safe handoff to your staff', 'No credit card, no long contract'],
}

const IMAGE = {
  src: '/pilot.webp',
  alt: 'The assistant mascot holding a gift box, with a calendar, a clock and a handshake floating around it',
  width: 640,
  height: 620,
}

/** The offer on the left, the form that takes it up on the right; stacked in that order on phones. */
export function Pilot() {
  return (
    <section id={SECTION.pilot} aria-labelledby="pilot-title" className="scroll-mt-24 bg-clay-canvas py-20 sm:py-24">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 sm:px-8 lg:grid-cols-2 lg:items-center lg:gap-16">
        <div>
          <SectionHeading id="pilot-title" title={COPY.title} subtitle={COPY.subtitle} />
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {COPY.checklist.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-clay-ink">
                <CheckIcon className="mt-1 size-4 shrink-0 text-clay-deep" />
                {item}
              </li>
            ))}
          </ul>
          <div className="mx-auto mt-6 max-w-xs sm:max-w-sm lg:max-w-md">
            <Illustration />
          </div>
        </div>
        <PilotForm />
      </div>
    </section>
  )
}

function Illustration() {
  const [missing, setMissing] = useState(false)
  if (missing) {
    return <div className="aspect-[640/620] w-full rounded-3xl bg-clay-peach/50" aria-hidden="true" />
  }
  return <img {...IMAGE} loading="lazy" decoding="async" onError={() => setMissing(true)} className="edge-fade h-auto w-full" />
}
