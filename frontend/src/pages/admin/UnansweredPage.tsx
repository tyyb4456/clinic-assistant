import { useId, useState } from 'react'
import type { UnansweredQuestion, UnansweredStatus } from '../../api/admin'
import { Dialog } from '../../components/admin/Dialog'
import { Spinner } from '../../components/admin/PageSpinner'
import { UnansweredList } from '../../components/admin/UnansweredList'
import { Button, Card, ErrorNotice, OwnerOnlyNotice, PageHeader } from '../../components/admin/ui'
import { useDocuments, useMe, useSetUnansweredStatus, useUnanswered } from '../../hooks/useAdmin'

const TABS: { value: UnansweredStatus; label: string; empty: string }[] = [
  {
    value: 'open',
    label: 'Open',
    empty: "Nothing open. When patients ask something the documents don't cover, it shows up here.",
  },
  { value: 'resolved', label: 'Resolved', empty: 'No resolved questions yet.' },
  { value: 'ignored', label: 'Ignored', empty: 'No ignored questions.' },
]

/** `/admin/unanswered`: what patients ask that the documents don't answer. */
export function UnansweredPage() {
  const [tab, setTab] = useState<UnansweredStatus>('open')
  const questions = useUnanswered(tab)
  const me = useMe()
  const setStatus = useSetUnansweredStatus()
  const [resolving, setResolving] = useState<UnansweredQuestion | null>(null)
  const [error, setError] = useState<string | null>(null)
  const isOwner = me.data?.role === 'owner'
  const current = TABS.find((t) => t.value === tab)!

  function change(q: UnansweredQuestion, status: UnansweredStatus, documentId?: string | null) {
    setError(null)
    setStatus.mutate(
      { id: q.id, status, resolved_by_document_id: documentId ?? null },
      {
        onSuccess: () => setResolving(null),
        onError: (e) => setError(e.message),
      },
    )
  }

  return (
    <>
      <PageHeader
        title="Unanswered questions"
        description="Questions patients asked that the documents don't answer, most asked first. Add the missing information to a document, then mark the question resolved."
      />

      <div className="flex flex-col gap-4">
        {me.data && !isOwner && (
          <OwnerOnlyNotice>Only the clinic owner can mark questions as resolved or ignored.</OwnerOnlyNotice>
        )}

        <div role="tablist" aria-label="Status" className="inline-flex self-start rounded-xl bg-gray-200/70 p-1">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={tab === t.value}
              onClick={() => setTab(t.value)}
              className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ${
                tab === t.value ? 'bg-clay-surface text-gray-900 shadow-clay' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {error && <ErrorNotice>{error}</ErrorNotice>}

        <Card>
          {questions.isPending ? (
            <div className="flex items-center gap-3 px-5 py-10 text-sm text-gray-500">
              <Spinner /> Loading…
            </div>
          ) : questions.error ? (
            <div className="p-5">
              <ErrorNotice onRetry={() => questions.refetch()}>Couldn't load questions: {questions.error.message}</ErrorNotice>
            </div>
          ) : questions.data.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-gray-500">{current.empty}</p>
          ) : (
            <UnansweredList
              questions={questions.data}
              canEdit={isOwner}
              busyId={setStatus.isPending ? (setStatus.variables?.id ?? null) : null}
              onResolve={(q) => {
                setError(null)
                setResolving(q)
              }}
              onIgnore={(q) => change(q, 'ignored')}
              onReopen={(q) => change(q, 'open')}
            />
          )}
        </Card>
      </div>

      <ResolveDialog
        question={resolving}
        busy={setStatus.isPending}
        onClose={() => setResolving(null)}
        onResolve={(q, documentId) => change(q, 'resolved', documentId)}
      />
    </>
  )
}

function ResolveDialog({
  question,
  busy,
  onClose,
  onResolve,
}: {
  question: UnansweredQuestion | null
  busy: boolean
  onClose: () => void
  onResolve: (q: UnansweredQuestion, documentId: string | null) => void
}) {
  const documents = useDocuments()
  const [documentId, setDocumentId] = useState('')
  const selectId = useId()
  const ready = documents.data?.filter((d) => d.status === 'ready') ?? []

  return (
    <Dialog
      open={question !== null}
      title="Mark as resolved"
      onClose={() => {
        setDocumentId('')
        onClose()
      }}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            busy={busy}
            onClick={() => {
              if (!question) return
              onResolve(question, documentId || null)
              setDocumentId('')
            }}
          >
            Mark resolved
          </Button>
        </>
      }
    >
      <p dir="auto" className="rounded-xl bg-gray-50 px-3 py-2 text-gray-900">
        {question?.sample_question}
      </p>
      <label htmlFor={selectId} className="mt-4 flex flex-col gap-1.5 font-medium text-gray-800">
        Which document answers it now? <span className="font-normal text-gray-500">Optional</span>
        <select
          id={selectId}
          value={documentId}
          onChange={(e) => setDocumentId(e.target.value)}
          className="h-9 rounded-xl border border-gray-300 bg-clay-surface px-2.5 font-normal focus:border-chat-header focus:ring-2 focus:ring-chat-header/20 focus:outline-none"
        >
          <option value="">No document</option>
          {ready.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title}
            </option>
          ))}
        </select>
      </label>
      <p className="mt-3 text-xs text-gray-500">If a patient asks it again and it still can't be answered, it comes back to Open.</p>
    </Dialog>
  )
}
