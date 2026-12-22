import { m } from 'framer-motion'
import { FeatureCard, type Feature } from './FeatureCard'
import { inView, stagger } from './motion'
import { SectionHeading } from './SectionHeading'
import { SECTION, TINTS } from './site'

const COPY = {
  badge: 'Features',
  title: "Everything a front desk needs, nothing it shouldn't do.",
  subtitle: 'Accurate, safe and easy to keep up to date.',
}

/** Icons are cut from assets-src/features/*.jpeg by scripts/landing-images.py. */
const FEATURES: Feature[] = [
  { icon: '/features/sources.webp', title: 'Answers with sources', text: 'Every answer names the document it came from, with the page number for PDFs.' },
  { icon: '/features/languages.webp', title: 'English + Urdu', text: 'Understands English, Urdu and Roman Urdu questions.' },
  { icon: '/features/handoff.webp', title: 'Safe handoff', text: 'Medical questions are left to your staff, emergencies sent to urgent care, and your team gets an email alert.' },
  { icon: '/features/updates.webp', title: 'Instant updates', text: 'Upload a new fee list and answers change right away.' },
  { icon: '/features/unanswered.webp', title: 'Unanswered questions log', text: "See what patients ask that your documents don't cover." },
  { icon: '/features/quality.webp', title: 'Quality dashboard', text: 'Accuracy, speed and cost, tracked on every update.' },
]

/** 'cards': each card has its own icon. 'single': the whole 3x2 illustration above text-only cards. */
const MODE: 'cards' | 'single' = 'cards'

const SINGLE_IMAGE = {
  src: '/features.webp',
  alt: 'Six clay icons: a document with a magnifier, speech bubbles with a globe, a shield with a heart, a refreshing document, an inbox with a question mark and a rising bar chart',
  width: 1344,
  height: 756,
}

export function Features() {
  const single = (MODE as string) === 'single'

  return (
    <section id={SECTION.features} aria-labelledby="features-title" className="scroll-mt-28 bg-clay-canvas-alt py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading id="features-title" badge={COPY.badge} title={COPY.title} subtitle={COPY.subtitle} />

        {single && (
          <img {...SINGLE_IMAGE} loading="lazy" decoding="async" className="edge-fade mx-auto mt-12 h-auto w-full max-w-4xl" />
        )}

        <m.ul
          {...inView}
          variants={stagger(0.12)}
          className="mt-14 grid gap-4 sm:mt-16 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3"
        >
          {FEATURES.map((feature, index) => (
            <FeatureCard
              key={feature.title}
              feature={feature}
              index={index}
              tint={TINTS[index % TINTS.length]}
              showIcon={!single}
            />
          ))}
        </m.ul>
      </div>
    </section>
  )
}
