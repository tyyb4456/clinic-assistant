import { SectionHeading } from './SectionHeading'
import { SECTION } from './site'

const COPY = {
  title: 'You send the documents. We\u00a0do\u00a0the\u00a0setup.',
}

const STEPS = [
  {
    title: 'Upload your documents',
    text: 'Add your fees, doctor timings, test preparation and policies as PDF, Word or text files.',
  },
  {
    title: 'We set up your assistant',
    text: 'It learns only from your files, so it never makes up prices or timings.',
  },
  {
    title: 'Patients get instant answers',
    text: 'Every answer shows its source. For medical questions they are told to contact your staff, and your team gets an email.',
  },
]

/** Three scenes in one picture, one above each step from md up. */
const IMAGE = {
  src: '/how-it-works.webp',
  alt: 'Three scenes: documents uploaded into a folder, the assistant mascot reading them, and a chat answer with a check mark and a shield',
  width: 1264,
  height: 430,
}

/** A row of round dots, drawn as a background so it is there without script or animation. */
const DOTS_X = 'bg-[radial-gradient(circle,var(--color-clay-mint-strong)_1.5px,transparent_2px)] bg-[length:10px_4px] bg-repeat-x bg-center h-1'
const DOTS_Y = 'bg-[radial-gradient(circle,var(--color-clay-mint-strong)_1.5px,transparent_2px)] bg-[length:4px_10px] bg-repeat-y bg-center w-1'

export function HowItWorks() {
  return (
    <section id={SECTION.howItWorks} aria-labelledby="how-title" className="scroll-mt-24 bg-clay-canvas pt-10 pb-20 sm:pt-14 sm:pb-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading id="how-title" title={COPY.title} align="center" />

        <img {...IMAGE} loading="lazy" decoding="async" className="edge-fade mt-8 h-auto w-full sm:mt-10" />

        <ol className="mt-8 grid gap-9 md:grid-cols-3 md:gap-0">
          {STEPS.map((step, index) => {
            const last = index === STEPS.length - 1
            return (
              <li key={step.title} className="relative flex gap-4 md:flex-col md:items-center md:gap-0 md:px-6">
                {!last && (
                  <>
                    <span aria-hidden="true" className={`absolute top-14 -bottom-7 left-5 md:hidden ${DOTS_Y}`} />
                    {/* From this number to the next: both sit in the middle of their column */}
                    <span aria-hidden="true" className={`absolute top-5 right-[calc(-50%+2.25rem)] left-[calc(50%+2.25rem)] hidden md:block ${DOTS_X}`} />
                  </>
                )}
                <span
                  aria-hidden="true"
                  className="grid size-11 shrink-0 place-items-center rounded-full bg-clay-mint text-lg font-extrabold text-clay-deep"
                >
                  {index + 1}
                </span>
                <div className="flex-1 md:mt-4 md:max-w-xs md:text-center">
                  <h3 className="pt-2 text-xl font-extrabold tracking-[-0.01em] text-clay-ink md:pt-0">
                    <span className="sr-only">Step {index + 1}: </span>
                    {step.title}
                  </h3>
                  <p className="mt-2 leading-relaxed text-pretty text-clay-muted">{step.text}</p>
                </div>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
