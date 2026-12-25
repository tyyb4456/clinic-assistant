import { PilotForm } from './PilotForm'
import { SectionHeading } from './SectionHeading'
import { SECTION } from './site'

const COPY = { title: 'Try it on your own clinic, free for 14 days.' }

/** The offer on the left, the form that takes it up on the right; stacked in that order on phones. */
export function Pilot() {
  return (
    <section id={SECTION.pilot} aria-labelledby="pilot-title" className="scroll-mt-20 bg-clay-canvas py-20 sm:py-28">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 sm:px-8 lg:grid-cols-2 lg:items-center lg:gap-16">
        <SectionHeading id="pilot-title" title={COPY.title} />
        <PilotForm />
      </div>
    </section>
  )
}
