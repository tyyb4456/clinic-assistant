import { DocumentIcon } from './icons'

/** Taken from the demo clinic's fee schedule (backend/scripts/make_sample_docs.py): the live demo answers the same. */
const SAMPLE = {
  label: 'Example question and answer',
  question: 'Dr. Ayesha Khan ki fees kitni hai?',
  answer: 'Pehli visit Rs\u00a03,500 hai aur follow-up Rs\u00a02,000.',
  source: 'Fee Schedule',
  page: 'p. 1',
  note: 'From the demo clinic, which is fictional.',
}

/** One real exchange in the hero: a Roman Urdu question, the answer, and the document it came from. */
export function SampleAnswer({ className = '' }: { className?: string }) {
  return (
    <figure className={className} aria-label={SAMPLE.label}>
      <div className="flex max-w-md flex-col gap-2.5 text-[15px] leading-snug text-clay-ink">
        <p lang="ur-Latn" className="max-w-[85%] self-end rounded-2xl rounded-br-md bg-clay-bubble-sky px-4 py-2.5">
          {SAMPLE.question}
        </p>
        <div className="max-w-[90%] self-start rounded-2xl rounded-bl-md bg-clay-butter px-4 py-3">
          <p lang="ur-Latn">{SAMPLE.answer}</p>
          <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-clay-surface px-2.5 py-1 text-[13px]">
            <DocumentIcon className="size-4 text-clay-muted" />
            <span className="font-bold">{SAMPLE.source}</span>
            <span className="text-clay-muted">{SAMPLE.page}</span>
          </p>
        </div>
      </div>
      <figcaption className="mt-3 text-sm text-clay-muted">{SAMPLE.note}</figcaption>
    </figure>
  )
}
