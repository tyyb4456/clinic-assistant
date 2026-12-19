import type { UnansweredQuestion, UnansweredReason } from '../../api/admin'
import type { Language } from '../../api/patient'
import { formatWhen } from './format'
import { Button } from './ui'

const REASON: Record<UnansweredReason, { label: string; hint: string }> = {
  not_in_docs: { label: 'Not in documents', hint: 'No document covers this. Add it to a document, then mark it resolved.' },
  low_confidence: { label: 'Unsure answer', hint: 'The documents only partly cover this.' },
  handed_off: { label: 'Sent to staff', hint: 'Medical advice or an emergency: the assistant handed it to staff.' },
}

const LANGUAGE: Record<Language, string> = { en: 'English', ur: 'Urdu', roman_ur: 'Roman Urdu' }

const ARABIC_SCRIPT = /[\u0600-\u06FF]/

interface Props {
  questions: UnansweredQuestion[]
  canEdit: boolean
  busyId: string | null
  onResolve: (q: UnansweredQuestion) => void
  onIgnore: (q: UnansweredQuestion) => void
  onReopen: (q: UnansweredQuestion) => void
}

/** Most asked first (the API sorts). The count is what the owner should act on. */
export function UnansweredList({ questions, canEdit, busyId, onResolve, onIgnore, onReopen }: Props) {
  return (
    <ul className="divide-y divide-gray-100">
      {questions.map((q) => {
        const reason = REASON[q.reason]
        const busy = busyId === q.id
        return (
          <li key={q.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start">
            <div className="flex w-16 shrink-0 flex-row items-baseline gap-1.5 sm:flex-col sm:items-start sm:gap-0">
              <span className="text-2xl font-semibold text-gray-900 tabular-nums">{q.occurrences}</span>
              <span className="text-xs text-gray-500">{q.occurrences === 1 ? 'time' : 'times'}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p
                dir="auto"
                className={`text-gray-900 ${ARABIC_SCRIPT.test(q.sample_question) ? 'font-urdu text-base leading-loose' : 'text-sm font-medium'}`}
              >
                {q.sample_question}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
                <span
                  title={reason.hint}
                  className={`rounded-full px-2 py-0.5 font-medium ${
                    q.reason === 'handed_off' ? 'bg-amber-50 text-amber-800' : 'bg-gray-100 text-gray-700'
                  }`}
                >
                  {reason.label}
                </span>
                {q.language && <span>{LANGUAGE[q.language] ?? q.language}</span>}
                <span aria-hidden>·</span>
                <span>Last asked {formatWhen(q.last_asked_at)}</span>
                {q.occurrences > 1 && (
                  <>
                    <span aria-hidden>·</span>
                    <span>first {formatWhen(q.first_asked_at)}</span>
                  </>
                )}
              </div>
              {q.status === 'resolved' && (
                <p className="mt-1.5 text-xs text-emerald-800">
                  Resolved{q.resolved_by_document_title ? <> by “{q.resolved_by_document_title}”</> : null}
                </p>
              )}
            </div>
            {canEdit && (
              <div className="flex shrink-0 gap-2 sm:pt-0.5">
                {q.status === 'open' ? (
                  <>
                    <Button size="sm" variant="primary" onClick={() => onResolve(q)} disabled={busy}>
                      Resolve
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => onIgnore(q)} busy={busy}>
                      Ignore
                    </Button>
                  </>
                ) : (
                  <Button size="sm" onClick={() => onReopen(q)} busy={busy}>
                    Reopen
                  </Button>
                )}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
