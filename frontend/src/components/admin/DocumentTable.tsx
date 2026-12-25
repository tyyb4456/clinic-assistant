import { CATEGORIES, type AdminDocument, type DocumentStatus } from '../../api/admin'
import { isInProgress } from '../../hooks/useAdmin'
import { Spinner } from './PageSpinner'
import { formatWhen } from './format'
import { Button } from './ui'

const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.value, c.label]))

const STATUS: Record<DocumentStatus, { label: string; className: string }> = {
  pending: { label: 'Queued', className: 'bg-gray-100 text-gray-700' },
  processing: { label: 'Processing', className: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200' },
  ready: { label: 'Ready', className: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200' },
  failed: { label: 'Failed', className: 'bg-red-50 text-red-700 ring-1 ring-red-200' },
}

export function StatusBadge({ status }: { status: DocumentStatus }) {
  const { label, className } = STATUS[status]
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${className}`}>
      {status === 'processing' || status === 'pending' ? (
        <Spinner className="size-3 text-current" />
      ) : (
        <span className="size-1.5 rounded-full bg-current" aria-hidden />
      )}
      {label}
    </span>
  )
}

interface Props {
  documents: AdminDocument[]
  onReplace: (doc: AdminDocument) => void
  onDelete: (doc: AdminDocument) => void
  onRetry: (doc: AdminDocument) => void
  /** Id of the document an action is running on, to show it busy. */
  busyId: string | null
}

/**
 * Active documents. A new version that is still processing (or failed) is shown under the
 * version it replaces: the old one keeps answering patients until the new one is ready.
 */
export function DocumentTable({ documents, onReplace, onDelete, onRetry, busyId }: Props) {
  const ids = new Set(documents.map((d) => d.id))
  const replacing = new Map<string, AdminDocument>() // old document id -> its unfinished new version
  for (const doc of documents) {
    if (doc.replaces_document_id && doc.status !== 'ready' && ids.has(doc.replaces_document_id)) {
      replacing.set(doc.replaces_document_id, doc)
    }
  }
  const nested = new Set([...replacing.values()].map((d) => d.id))
  const rows = documents.filter((d) => !nested.has(d.id))

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        {/* Phones: each row wraps, name and status first, actions under them */}
        <thead className="border-b border-gray-200 text-sm text-gray-600 max-sm:sr-only">
          <tr>
            <th scope="col" className="py-3 pr-3 pl-5 font-medium">Document</th>
            <th scope="col" className="hidden px-3 py-3 font-medium sm:table-cell">Category</th>
            <th scope="col" className="px-3 py-3 font-medium">Status</th>
            <th scope="col" className="hidden px-3 py-3 font-medium md:table-cell">Uploaded</th>
            <th scope="col" className="py-3 pr-5 pl-3 text-right font-medium">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 max-sm:block">
          {rows.map((doc) => {
            const next = replacing.get(doc.id)
            const busy = busyId === doc.id || (next !== undefined && busyId === next.id)
            return (
              <tr key={doc.id} className="align-top max-sm:flex max-sm:flex-wrap max-sm:items-start">
                <td className="py-3.5 pr-3 pl-5 max-sm:min-w-0 max-sm:flex-1 max-sm:pb-1 max-sm:break-words">
                  <div className="font-medium text-gray-900">{doc.title}</div>
                  <div className="mt-0.5 text-xs text-gray-500">
                    {doc.original_filename}
                    {doc.version > 1 && <>, version {doc.version}</>}
                    {doc.status === 'ready' && <>, {doc.chunk_count} {doc.chunk_count === 1 ? 'section' : 'sections'}</>}
                  </div>
                  {doc.status === 'failed' && doc.error_message && (
                    <p className="mt-1.5 text-xs text-red-700">{doc.error_message}</p>
                  )}
                  {next && <ReplacementLine next={next} onRetry={onRetry} onDiscard={onDelete} busy={busy} />}
                </td>
                <td className="hidden px-3 py-3.5 text-gray-700 sm:table-cell">{CATEGORY_LABEL[doc.category]}</td>
                <td className="px-3 py-3.5 max-sm:pr-5">
                  <StatusBadge status={doc.status} />
                </td>
                <td className="hidden px-3 py-3.5 whitespace-nowrap text-gray-600 md:table-cell">{formatWhen(doc.created_at)}</td>
                <td className="py-3 pr-5 pl-3 max-sm:basis-full max-sm:pt-1">
                  <div className="flex justify-end gap-2">
                    {doc.status === 'failed' && (
                      <Button size="sm" onClick={() => onRetry(doc)} disabled={busy}>
                        Retry
                      </Button>
                    )}
                    {doc.status === 'ready' && (
                      <Button size="sm" onClick={() => onReplace(doc)} disabled={busy || next !== undefined}>
                        Replace
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => onDelete(doc)} disabled={busy || isInProgress(doc)}>
                      Delete
                    </Button>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function ReplacementLine({
  next,
  onRetry,
  onDiscard,
  busy,
}: {
  next: AdminDocument
  onRetry: (doc: AdminDocument) => void
  onDiscard: (doc: AdminDocument) => void
  busy: boolean
}) {
  const failed = next.status === 'failed'
  return (
    <div
      className={`mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl px-3 py-2 text-xs ${
        failed ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-900'
      }`}
    >
      <StatusBadge status={next.status} />
      <span className="min-w-0 flex-1">
        {failed ? (
          <>
            New version ({next.original_filename}) failed{next.error_message ? `: ${next.error_message}` : ''}. Patients
            still get answers from this version.
          </>
        ) : (
          <>New version ({next.original_filename}) is being processed. Patients get this version until it's ready.</>
        )}
      </span>
      {failed && (
        <span className="flex gap-2">
          <Button size="sm" onClick={() => onRetry(next)} disabled={busy}>
            Retry
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onDiscard(next)} disabled={busy}>
            Discard
          </Button>
        </span>
      )}
    </div>
  )
}
