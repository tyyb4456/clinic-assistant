import { useId, useState } from 'react'
import { CATEGORIES, type AdminDocument, type Category, type UploadResponse } from '../../api/admin'
import { ConfirmDialog, Dialog } from '../../components/admin/Dialog'
import { DocumentTable } from '../../components/admin/DocumentTable'
import { Spinner } from '../../components/admin/PageSpinner'
import { UploadDropzone } from '../../components/admin/UploadDropzone'
import { Button, Card, ErrorNotice, PageHeader } from '../../components/admin/ui'
import {
  isInProgress,
  useDeleteDocument,
  useDocuments,
  useReplaceDocument,
  useRetryDocument,
  useUploadDocument,
} from '../../hooks/useAdmin'

type Notice = { tone: 'success' | 'info'; text: string } | null

/** `/admin/documents`: upload, replace, retry and delete the clinic's documents. */
export function DocumentsPage() {
  const documents = useDocuments()
  const retry = useRetryDocument()
  const remove = useDeleteDocument()
  const [replacing, setReplacing] = useState<AdminDocument | null>(null)
  const [deleting, setDeleting] = useState<AdminDocument | null>(null)
  const [notice, setNotice] = useState<Notice>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const busyId = (retry.isPending && retry.variables) || (remove.isPending && remove.variables) || null
  const processing = documents.data?.filter(isInProgress).length ?? 0

  function uploaded(result: UploadResponse, replaced?: AdminDocument) {
    setActionError(null)
    if (result.duplicate) {
      setNotice({ tone: 'info', text: `This exact file is already uploaded as "${result.document.title}". Nothing changed.` })
    } else if (replaced) {
      setNotice({
        tone: 'success',
        text: `New version of "${replaced.title}" uploaded. Patients get the old version until the new one is ready.`,
      })
    } else {
      setNotice({ tone: 'success', text: `"${result.document.title}" uploaded. It can answer questions once it's ready.` })
    }
  }

  return (
    <>
      <PageHeader
        title="Documents"
        description="The assistant answers patients only from these documents. Upload a new fee list or timetable and the next answer uses it."
      />

      <div className="flex flex-col gap-6">
        <Card className="p-5">
          <UploadPanel onUploaded={(r) => uploaded(r)} />
        </Card>

        {notice && (
          <div
            role="status"
            className={`flex items-start justify-between gap-3 rounded-xl px-4 py-3 text-sm ${
              notice.tone === 'success' ? 'bg-emerald-50 text-emerald-900' : 'bg-gray-100 text-gray-800'
            }`}
          >
            <span>{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} className="text-xs font-medium underline underline-offset-2">
              Dismiss
            </button>
          </div>
        )}
        {actionError && <ErrorNotice>{actionError}</ErrorNotice>}

        <Card>
          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-gray-900">
              Active documents
              {documents.data && <span className="ml-1.5 font-normal text-gray-500">({documents.data.length})</span>}
            </h2>
            {processing > 0 && (
              <span className="flex items-center gap-2 text-xs text-gray-500" role="status">
                <Spinner className="size-3.5" />
                Processing {processing} {processing === 1 ? 'document' : 'documents'}…
              </span>
            )}
          </div>
          {documents.isPending ? (
            <div className="flex items-center gap-3 px-5 py-10 text-sm text-gray-500">
              <Spinner /> Loading documents…
            </div>
          ) : documents.error ? (
            <div className="p-5">
              <ErrorNotice onRetry={() => documents.refetch()}>Couldn't load documents: {documents.error.message}</ErrorNotice>
            </div>
          ) : documents.data.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-gray-500">
              No documents yet. Upload the clinic's fee list, doctor timings or policies to start answering patients.
            </p>
          ) : (
            <DocumentTable
              documents={documents.data}
              busyId={busyId}
              onReplace={(doc) => {
                setActionError(null)
                setReplacing(doc)
              }}
              onDelete={setDeleting}
              onRetry={(doc) =>
                retry.mutate(doc.id, {
                  onSuccess: () => setActionError(null),
                  onError: (e) => setActionError(`Couldn't retry "${doc.title}": ${e.message}`),
                })
              }
            />
          )}
        </Card>
      </div>

      <ReplaceDialog
        document={replacing}
        onClose={() => setReplacing(null)}
        onReplaced={(result, old) => {
          setReplacing(null)
          uploaded(result, old)
        }}
      />

      <ConfirmDialog
        open={deleting !== null}
        title={deleting?.replaces_document_id && deleting.status !== 'ready' ? 'Discard the new version?' : 'Delete this document?'}
        confirmLabel={deleting?.replaces_document_id && deleting.status !== 'ready' ? 'Discard' : 'Delete'}
        busy={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return
          remove.mutate(deleting.id, {
            onSuccess: () => {
              setActionError(null)
              setNotice({ tone: 'info', text: `"${deleting.title}" removed. The assistant no longer answers from it.` })
            },
            onError: (e) => setActionError(`Couldn't delete "${deleting.title}": ${e.message}`),
            onSettled: () => setDeleting(null),
          })
        }}
      >
        {deleting && (
          <p>
            <strong className="font-medium text-gray-900">{deleting.title}</strong> ({deleting.original_filename}) will no
            longer be used to answer patients. Past answers keep their citations.
          </p>
        )}
      </ConfirmDialog>
    </>
  )
}

/** Guess the category from the file name ("fee_list_2027.pdf" -> fees). Staff can change it. */
function guessCategory(filename: string): Category {
  const name = filename.toLowerCase()
  if (/fee|price|rate|charges/.test(name)) return 'fees'
  if (/timing|schedule|hours|roster/.test(name)) return 'timings'
  if (/test|prep|fasting|lab/.test(name)) return 'test_prep'
  if (/polic|appointment|booking|follow/.test(name)) return 'policies'
  if (/faq|question/.test(name)) return 'faq'
  return 'other'
}

function titleFromFilename(filename: string): string {
  const stem = filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
  return stem ? stem[0].toUpperCase() + stem.slice(1) : ''
}

function UploadPanel({ onUploaded }: { onUploaded: (result: UploadResponse) => void }) {
  const upload = useUploadDocument()
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<Category>('other')
  const titleId = useId()
  const categoryId = useId()

  function pick(next: File) {
    upload.reset()
    setFile(next)
    setTitle(titleFromFilename(next.name))
    setCategory(guessCategory(next.name))
  }

  if (!file) return <UploadDropzone onFile={pick} />

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        upload.mutate(
          { file, title, category },
          {
            onSuccess: (result) => {
              setFile(null)
              onUploaded(result)
            },
          },
        )
      }}
      className="flex flex-col gap-4"
    >
      <div className="flex items-center justify-between gap-3 rounded-xl bg-gray-50 px-4 py-3 text-sm">
        <span className="min-w-0 truncate font-medium text-gray-900">{file.name}</span>
        <span className="shrink-0 text-xs text-gray-500">{(file.size / 1024).toFixed(0)} KB</span>
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_14rem]">
        <label htmlFor={titleId} className="flex flex-col gap-1.5 text-sm font-medium text-gray-800">
          Title
          <input
            id={titleId}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            className="h-9 rounded-xl border border-gray-300 px-3 font-normal focus:border-chat-header focus:ring-2 focus:ring-chat-header/20 focus:outline-none"
          />
        </label>
        <label htmlFor={categoryId} className="flex flex-col gap-1.5 text-sm font-medium text-gray-800">
          Category
          <select
            id={categoryId}
            value={category}
            onChange={(e) => setCategory(e.target.value as Category)}
            className="h-9 rounded-xl border border-gray-300 bg-clay-surface px-2.5 font-normal focus:border-chat-header focus:ring-2 focus:ring-chat-header/20 focus:outline-none"
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {upload.error && <ErrorNotice>{upload.error.message}</ErrorNotice>}
      <div className="flex justify-end gap-2">
        <Button onClick={() => setFile(null)} disabled={upload.isPending}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" busy={upload.isPending}>
          Upload
        </Button>
      </div>
    </form>
  )
}

function ReplaceDialog({
  document,
  onClose,
  onReplaced,
}: {
  document: AdminDocument | null
  onClose: () => void
  onReplaced: (result: UploadResponse, old: AdminDocument) => void
}) {
  const replace = useReplaceDocument()

  function close() {
    if (replace.isPending) return
    replace.reset()
    onClose()
  }

  return (
    <Dialog open={document !== null} title={`Replace "${document?.title ?? ''}"`} onClose={close} footer={<Button onClick={close}>Cancel</Button>}>
      <p className="mb-4">
        Upload the new version. The current one (version {document?.version}) keeps answering patients until the new one
        is ready, then it is switched over at once.
      </p>
      {replace.isPending ? (
        <div className="flex items-center gap-3 rounded-[22px] bg-clay-cream px-4 py-6 shadow-clay text-sm text-gray-600">
          <Spinner /> Uploading…
        </div>
      ) : (
        <UploadDropzone
          compact
          onFile={(file) =>
            document &&
            replace.mutate({ id: document.id, file }, { onSuccess: (result) => onReplaced(result, document) })
          }
        />
      )}
      {replace.error && (
        <div className="mt-3">
          <ErrorNotice>{replace.error.message}</ErrorNotice>
        </div>
      )}
    </Dialog>
  )
}
