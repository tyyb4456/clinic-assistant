import type { Citation } from '../../api/patient'
import type { ChatText } from './chatText'

/** "Source: Fee Schedule, p. 2" under an answer. One chip per document and page. */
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
    <ul className="mt-1.5 flex flex-wrap gap-1" aria-label={text.source}>
      {unique.map((c) => (
        <CitationChip key={c.chunk_id} citation={c} text={text} />
      ))}
    </ul>
  )
}

export function CitationChip({ citation, text }: { citation: Citation; text: ChatText }) {
  const page = citation.page_number ? `${text.separator}${text.page(citation.page_number)}` : ''
  return (
    <li
      dir="auto"
      title={citation.section_title ?? undefined}
      className="inline-flex max-w-full items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] leading-4 text-emerald-800 ring-1 ring-emerald-700/15"
    >
      <svg viewBox="0 0 16 16" className="size-3 shrink-0" aria-hidden="true" fill="currentColor">
        <path d="M4 1.5h5.5L13 5v9.5H4z" opacity=".25" />
        <path d="M4 1h5.7L13.5 4.8V15H3V1zm1 1v12h7.5V5.5H9V2zm5 .7V4.5h1.8z" />
      </svg>
      <span className="truncate">
        {text.source}: {citation.document_title}
        {page}
      </span>
    </li>
  )
}
