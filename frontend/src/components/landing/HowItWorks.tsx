import { m } from 'framer-motion'
import { DottedConnector } from './DottedConnector'
import { floatStyle, inView, stagger } from './motion'
import { SectionHeading } from './SectionHeading'
import { SECTION } from './site'
import { StepCard, type StepImage } from './StepCard'

const COPY = {
  badge: 'How it works',
  title: 'Live in minutes, not weeks.',
  subtitle: 'No technical setup on your side. Upload your documents and your assistant is ready.',
}

const STEPS = [
  {
    title: 'Upload your documents',
    text: 'Add your fees, doctor timings, test preparation and policies as PDF, Word or text files.',
    image: { src: '/how/step1.png', alt: 'Documents going into a folder with an upload arrow', width: 600, height: 600 },
  },
  {
    title: 'We set up your assistant',
    text: 'It learns only from your files, so it never makes up prices or timings.',
    image: { src: '/how/step2.png', alt: 'The assistant mascot reading an open book', width: 600, height: 600 },
  },
  {
    title: 'Patients get instant answers',
    text: 'Every answer shows its source. For medical questions they are told to contact your staff, and your team gets an email.',
    image: { src: '/how/step3.png', alt: 'A chat bubble with a check mark and a shield', width: 600, height: 600 },
  },
] satisfies { title: string; text: string; image: StepImage }[]

/** 'single': one 3-scene image with the steps below it. 'cards': one card per step, using each step's image. */
const MODE: 'single' | 'cards' = 'single'

const SINGLE_IMAGE = {
  src: '/how-it-works.webp',
  alt: 'Three scenes: documents uploaded into a folder, the assistant mascot reading them, and a chat answer with a check mark and a shield',
  width: 1264,
  height: 430,
}

export function HowItWorks() {
  const cards = (MODE as string) === 'cards'

  return (
    <section
      id={SECTION.howItWorks}
      aria-labelledby="how-title"
      className="scroll-mt-28 bg-[linear-gradient(180deg,var(--color-clay-canvas),var(--color-clay-canvas-alt))] py-24 sm:py-32"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading id="how-title" badge={COPY.badge} title={COPY.title} subtitle={COPY.subtitle} />

        {!cards && (
          <div className="mt-14 sm:mt-16">
            <img
              {...SINGLE_IMAGE}
              loading="lazy"
              decoding="async"
              className="clay-float edge-fade h-auto w-full"
              style={floatStyle(7, 0.4, -8)}
            />
          </div>
        )}

        <m.ol
          {...inView}
          variants={stagger(0.2)}
          className={`relative grid gap-10 md:grid-cols-3 md:gap-8 ${cards ? 'mt-20 md:gap-10' : 'mt-8 sm:mt-10'}`}
        >
          <DottedConnector orientation="horizontal" count={STEPS.length} className="absolute inset-x-0 top-0.5 hidden h-10 md:block" />
          {STEPS.map((step, index) => (
            <StepCard
              key={step.title}
              number={index + 1}
              title={step.title}
              text={step.text}
              image={cards ? step.image : undefined}
              hasNext={index < STEPS.length - 1}
            />
          ))}
        </m.ol>
      </div>
    </section>
  )
}
