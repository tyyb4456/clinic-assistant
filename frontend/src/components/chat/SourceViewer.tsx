import { useEffect, useId, useRef, useState } from 'react'
import { ApiError } from '../../api/client'
import type { Citation, SourceDetail } from '../../api/patient'
import type { ChatText } from './chatText'
import { hasUrduScript } from './chatText'

export interface OpenSource {
  messageId: string
  citation: Citation
  text: ChatText // in the answer's language
}

interface Props {
  source: OpenSource | null
  load: (messageId: string, documentId: string, signal: AbortSignal) => Promise<SourceDetail>
  loadFile: (messageId: string, documentId: string, signal: AbortSignal) => Promise<Blob>
  onClose: () => void
}

/** The document behind an answer: the part that was used, and the original file. */
export function SourceViewer({ source, load, loadFile, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (source && !dialog.open) dialog.showModal()
    if (!source && dialog.open) dialog.close()
  }, [source])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose() // backdrop click
      }}
      className="clay-dialog m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-3xl overflow-hidden rounded-[24px] bg-clay-cream p-0 text-clay-ink shadow-clay-xl"
    >
      {source && (
        <SourceContent
          key={`${source.messageId}:${source.citation.chunk_id}`}
          source={source}
          titleId={titleId}
          load={load}
          loadFile={loadFile}
          onClose={onClose}
        />
      )}
    </dialog>
  )
}

type FileState = { state: 'loading' } | { state: 'ready'; url: string } | { state: 'failed' }

function SourceContent({
  source,
  titleId,
  load,
  loadFile,
  onClose,
}: Omit<Props, 'source'> & { source: OpenSource; titleId: string }) {
  const { messageId, citation, text } = source
  const documentId = citation.document_id
  const [detail, setDetail] = useState<SourceDetail | null>(null)
  const [problem, setProblem] = useState<'failed' | 'gone' | null>(null)
  const [file, setFile] = useState<FileState>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let url: string | null = null

    load(messageId, documentId, signal)
      .then(setDetail)
      .catch((error: unknown) => {
        if (!signal.aborted) setProblem(error instanceof ApiError && error.status === 410 ? 'gone' : 'failed')
      })
    // Fetched, not linked: the file needs the session header, which a plain link can't send
    loadFile(messageId, documentId, signal)
      .then((blob) => {
        if (signal.aborted) return
        url = URL.createObjectURL(blob)
        setFile({ state: 'ready', url })
      })
      .catch(() => {
        if (!signal.aborted) setFile({ state: 'failed' })
      })

    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [messageId, documentId, load, loadFile, attempt])

  const retry = () => {
    setProblem(null)
    setDetail(null)
    setFile({ state: 'loading' })
    setAttempt((n) => n + 1)
  }

  const isPdf = detail?.mime_type === 'application/pdf'
  const opensInBrowser = isPdf || detail?.mime_type === 'text/plain'
  const fileUrl = file.state === 'ready' ? file.url + (isPdf && citation.page_number ? `#page=${citation.page_number}` : '') : null
  // One chip stands for one page of a document: show that page's passages
  const passages = detail?.passages.filter((p) => p.page_number === citation.page_number) ?? []
  const urdu = hasUrduScript(text.sourceUsed)
  const label = urdu ? 'font-urdu leading-loose' : ''

  return (
    <div className="flex max-h-[calc(100dvh-1.5rem)] flex-col" dir={urdu ? 'rtl' : undefined}>
      <header className="flex items-start gap-3 px-5 pt-5 pb-3 sm:px-6">
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className={`text-lg font-extrabold break-words ${hasUrduScript(citation.document_title) ? 'font-urdu leading-loose' : ''}`}>
            <bdi>{citation.document_title}</bdi>
          </h2>
          {citation.page_number ? <p className={`text-sm text-clay-muted ${label}`}>{text.page(citation.page_number)}</p> : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={text.sourceClose}
          className="-me-2 -mt-1.5 grid size-11 shrink-0 place-items-center rounded-full text-clay-muted hover:bg-clay-well hover:text-clay-ink"
        >
          <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="m3.5 3.5 9 9m0-9-9 9" />
          </svg>
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 sm:px-6">
        {problem ? (
          <div role="alert" className="py-4">
            <p className={`text-[15px] ${label}`}>{problem === 'gone' ? text.sourceGone : text.sourceFailed}</p>
            {problem === 'failed' && (
              <button type="button" onClick={retry} className={`mt-2 min-h-11 text-sm font-bold text-clay-deep underline underline-offset-4 ${label}`}>
                {text.sourceRetry}
              </button>
            )}
          </div>
        ) : !detail ? (
          <div role="status" className="flex flex-col gap-2 py-2">
            <span className="sr-only">{text.sourceLoading}</span>
            <div className="h-4 w-40 animate-pulse rounded-full bg-clay-cream-deep" />
            <div className="h-24 animate-pulse rounded-2xl bg-clay-well" />
          </div>
        ) : (
          <>
            <h3 className={`text-sm font-bold text-clay-muted ${label}`}>{text.sourceUsed}</h3>
            <div className="mt-2 flex flex-col gap-2">
              {passages.map((p) => (
                <Passage key={p.chunk_id} content={p.content} />
              ))}
            </div>
            {/* Phones mostly can't show a PDF inside a page; there the button opens it */}
            {isPdf && fileUrl && navigator.pdfViewerEnabled && (
              <iframe
                src={`${fileUrl}${fileUrl.includes('#') ? '&' : '#'}navpanes=0`} // no thumbnail panel
                title={citation.document_title}
                className="mt-4 hidden h-[60dvh] w-full rounded-2xl bg-clay-well ring-1 ring-clay-cream-deep md:block"
              />
            )}
          </>
        )}
      </div>

      {detail && !problem && (
        <footer className="border-t border-clay-cream-deep px-5 py-3 sm:px-6">
          {fileUrl ? (
            <a
              href={fileUrl}
              {...(opensInBrowser ? { target: '_blank', rel: 'noopener' } : { download: detail.original_filename })}
              className={`inline-flex min-h-11 items-center rounded-full bg-clay-action px-5 text-sm font-bold text-clay-on-action shadow-clay-mint active:scale-[0.97] ${label}`}
            >
              {opensInBrowser ? text.sourceOpen : text.sourceDownload}
            </a>
          ) : (
            <p role="status" className={`flex min-h-11 items-center text-sm text-clay-muted ${label}`}>
              {file.state === 'failed' ? text.sourceNoFile : text.sourceLoading}
            </p>
          )}
        </footer>
      )}
    </div>
  )
}

/** The stored text of a passage: `#` marks a heading and ` | ` separates a table row's cells. */
function Passage({ content }: { content: string }) {
  return (
    <blockquote dir={hasUrduScript(content) ? 'rtl' : 'ltr'} className={`rounded-2xl bg-clay-mint px-4 py-3 text-[15px] text-clay-ink ${hasUrduScript(content) ? 'font-urdu leading-loose' : 'leading-relaxed'}`}>
      {content.split('\n').map((line, i) => {
        const heading = /^#{1,6}\s+(.*)$/.exec(line)
        if (heading) return <p key={i} className="font-bold">{heading[1]}</p>
        if (!line.trim()) return <br key={i} />
        return <p key={i} className="break-words">{line.split(/\s*\|\s*/).join(' · ')}</p>
      })}
    </blockquote>
  )
}
