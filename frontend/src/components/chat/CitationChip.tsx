import type { Citation } from '../../api/patient'
import type { ChatText } from './chatText'

/** The documents an answer came from, under it. One entry per document and page. */
export function CitationChips({ citations, text }: { citations: Citation[]; text: ChatText }) {
  const seen = new Set<string>()
  const unique = citations.filter((c) => {
    const key = `${c.document_id}:${c.page_number ?? ''}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  if (!unique.length) return null

  return (
    <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={text.source}>
      {unique.map((c) => (
        <CitationChip key={c.chunk_id} citation={c} text={text} />
      ))}
    </ul>
  )
}

export function CitationChip({ citation, text }: { citation: Citation; text: ChatText }) {
  return (
    <li
      dir="auto"
      title={citation.section_title ?? undefined}
      className="inline-flex max-w-full items-center gap-1.5 rounded-xl bg-clay-surface/70 py-1 ps-2 pe-2.5 text-[13px] leading-5 ring-1 ring-clay-cream-deep"
    >
      <svg viewBox="0 0 16 16" className="size-4 shrink-0 text-clay-muted" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round">
        <path d="M4 1.75h5.25L12.5 5v9.25H4z" />
        <path d="M9 1.75V5.3h3.5M6 8.5h4.5M6 11h3" strokeLinecap="round" />
      </svg>
      <span className="truncate font-bold text-clay-ink">
        <span className="sr-only">{text.source}: </span>
        {citation.document_title}
      </span>
      {citation.page_number ? <span className="shrink-0 text-clay-muted">{text.page(citation.page_number)}</span> : null}
    </li>
  )
}
