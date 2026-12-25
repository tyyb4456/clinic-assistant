import type { ReactNode } from 'react'
import { DocumentIcon, HandoffIcon } from './icons'
import { SectionHeading } from './SectionHeading'
import { SECTION } from './site'

/** The answers are the demo clinic's own (backend/scripts/make_sample_docs.py): the live demo says the same. */
const COPY = {
  title: 'What it does at your front desk',
  exampleLabel: 'Example',
  sources: {
    title: 'Answers with sources',
    question: "What is Dr. Ayesha Khan's fee?",
    answer: 'First visit Rs\u00a03,500, follow-up Rs\u00a02,000.',
    document: 'Fee Schedule',
    page: 'p. 1',
  },
  languages: {
    title: 'Three languages',
    en: 'What is the fee?',
    ur: 'فیس کتنی ہے؟',
    romanUrdu: 'Fees kitni hai?',
  },
  handoff: {
    title: 'Safe handoff',
    question: 'Which medicine should I take for my fever?',
    answer: "I can't give medical advice. Please contact the clinic staff.",
    alert: 'Staff alerted by email',
  },
  note: 'Examples from our demo clinic, which is fictional.',
}

/** Three large panels, each showing the feature at work. From md they stack over each other while scrolling. */
export function Features() {
  const { sources, languages, handoff } = COPY
  return (
    <section id={SECTION.features} aria-labelledby="features-title" className="scroll-mt-20 bg-clay-canvas py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading id="features-title" title={COPY.title} />

        <ul className="mt-12 space-y-6 md:mt-16 md:space-y-14">
          <Panel index={0} title={sources.title} icon="/features/sources.webp">
            <Patient>{sources.question}</Patient>
            <Assistant>
              {sources.answer}
              <span className="mt-3 flex w-fit items-center gap-1.5 rounded-lg bg-clay-mint px-2.5 py-1 text-sm text-clay-deep">
                <DocumentIcon className="size-4" />
                <span className="font-bold">{sources.document}</span>
                {sources.page}
              </span>
            </Assistant>
          </Panel>

          <Panel index={1} title={languages.title} icon="/features/languages.webp">
            <Patient>{languages.en}</Patient>
            <Patient lang="ur">{languages.ur}</Patient>
            <Patient lang="ur-Latn">{languages.romanUrdu}</Patient>
          </Panel>

          <Panel index={2} title={handoff.title} icon="/features/handoff.webp">
            <Patient>{handoff.question}</Patient>
            <Assistant>{handoff.answer}</Assistant>
            <p className="inline-flex items-center gap-2 self-start text-[15px] font-bold text-clay-deep">
              <HandoffIcon className="size-5" />
              {handoff.alert}
            </p>
          </Panel>
        </ul>

        <p className="mt-8 text-sm text-clay-muted">{COPY.note}</p>
      </div>
    </section>
  )
}

function Panel({ index, title, icon, children }: { index: number; title: string; icon: string; children: ReactNode }) {
  return (
    <li className="md:sticky" style={{ top: `calc(6rem + ${index * 1.25}rem)` }}>
      <div className="grid gap-3 rounded-3xl bg-clay-cream p-3 shadow-clay-lg md:min-h-[25rem] md:grid-cols-2 md:p-4">
        <div className="flex items-center justify-between gap-4 p-4 sm:p-6 md:flex-col md:items-start md:p-8">
          <img src={icon} alt="" width={256} height={256} loading="lazy" decoding="async" draggable={false} className="order-last size-20 shrink-0 select-none sm:size-28 md:order-none md:size-36" />
          <h3 className="text-[clamp(1.75rem,4vw,3.25rem)] leading-[1.04] font-extrabold tracking-[-0.03em] text-balance text-clay-ink">{title}</h3>
        </div>
        <div
          role="group"
          aria-label={`${COPY.exampleLabel}: ${title}`}
          className={`flex flex-col justify-center gap-3 rounded-2xl bg-clay-well p-5 text-base leading-snug text-clay-ink shadow-clay-inset sm:p-8 md:text-lg ${
            index % 2 ? 'md:order-first' : ''
          }`}
        >
          {children}
        </div>
      </div>
    </li>
  )
}

function Patient({ lang, children }: { lang?: 'ur' | 'ur-Latn'; children: ReactNode }) {
  return (
    <p
      lang={lang}
      dir={lang === 'ur' ? 'rtl' : undefined}
      className={`max-w-[85%] self-end rounded-2xl rounded-br-md bg-clay-bubble-mine px-4 py-2.5 ${lang === 'ur' ? 'font-urdu leading-[2.1]' : ''}`}
    >
      {children}
    </p>
  )
}

function Assistant({ children }: { children: ReactNode }) {
  return <div className="max-w-[90%] self-start rounded-2xl rounded-bl-md bg-clay-surface px-4 py-3">{children}</div>
}
