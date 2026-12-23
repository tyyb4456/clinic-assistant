import { FeatureItem, FeaturePanel, type Feature } from './FeatureCard'
import { DocumentIcon, HandoffIcon } from './icons'
import { SectionHeading } from './SectionHeading'
import { SECTION } from './site'

const COPY = {
  title: 'What it does at your front desk',
}

/** Icons are cut from assets-src/features/*.jpeg by scripts/landing-images.py. */
const SOURCES: Feature = {
  icon: '/features/sources.webp',
  title: 'Answers with sources',
  text: 'Every answer names the document it came from, with the page number for PDFs.',
}
const LANGUAGES: Feature = {
  icon: '/features/languages.webp',
  title: 'English and Urdu',
  text: 'Patients write the way they talk: English, Urdu or Roman Urdu.',
}
const HANDOFF: Feature = {
  icon: '/features/handoff.webp',
  title: 'Safe handoff',
  text: 'Medical questions are left to your staff, emergencies sent to urgent care, and your team gets an email alert.',
}
const MORE: Feature[] = [
  { icon: '/features/updates.webp', title: 'Instant updates', text: 'Upload a new fee list and answers change right away.' },
  { icon: '/features/unanswered.webp', title: 'Unanswered questions log', text: "See what patients ask that your documents don't cover." },
  { icon: '/features/quality.webp', title: 'Quality dashboard', text: 'Accuracy, speed and cost, tracked on every update.' },
]

/** Documents of the demo clinic, shown the way the chat shows them. */
const CITED = [
  { title: 'Fee Schedule', page: 'p. 1' },
  { title: 'Doctor Timings', page: 'p. 1' },
]

export function Features() {
  return (
    <section id={SECTION.features} aria-labelledby="features-title" className="scroll-mt-24 bg-clay-canvas-alt py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading id="features-title" title={COPY.title} />

        <ul className="mt-10 grid gap-4 sm:gap-5 lg:grid-cols-[5fr_6fr]">
          <FeaturePanel feature={SOURCES} tint="bg-clay-mint" large>
            <p className="mt-5 flex flex-wrap gap-2">
              {CITED.map((doc) => (
                <span key={doc.title} className="inline-flex items-center gap-1.5 rounded-lg bg-clay-surface px-2.5 py-1.5 text-sm text-clay-ink">
                  <DocumentIcon className="size-4 text-clay-muted" />
                  <span className="font-bold">{doc.title}</span>
                  <span className="text-clay-muted">{doc.page}</span>
                </span>
              ))}
            </p>
          </FeaturePanel>

          <FeaturePanel feature={LANGUAGES} tint="bg-clay-sky">
            <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 font-bold text-clay-on-sky">
              <span>What is the fee?</span>
              <span lang="ur" dir="rtl" className="font-urdu leading-[2.2] font-normal">
                فیس کتنی ہے؟
              </span>
              <span lang="ur-Latn">Fees kitni hai?</span>
            </p>
          </FeaturePanel>

          <FeaturePanel feature={HANDOFF} tint="bg-clay-peach">
            <p className="mt-4 inline-flex items-center gap-2 font-bold text-clay-on-peach">
              <HandoffIcon className="size-5" />
              Staff alerted by email
            </p>
          </FeaturePanel>
        </ul>

        <ul className="mt-12 grid gap-8 md:grid-cols-3 md:gap-10">
          {MORE.map((feature) => (
            <FeatureItem key={feature.title} feature={feature} />
          ))}
        </ul>
      </div>
    </section>
  )
}
