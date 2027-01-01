import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { EVAL_CATEGORIES, type EvalCategory, type EvalResult } from '../../api/admin'
import { EmptyState, controlClass } from '../admin/ui'
import { ARABIC_SCRIPT, BEHAVIOR_LABEL, LANGUAGE_LABEL, seconds } from './format'

interface Props {
  results: EvalResult[]
  runLabel: string
  /** The compared run's results, matched by question key. */
  compare?: { label: string; results: EvalResult[] }
}

const CATEGORY_ORDER = EVAL_CATEGORIES.map((c) => c.value)
const CATEGORY_LABEL = Object.fromEntries(EVAL_CATEGORIES.map((c) => [c.value, c.label])) as Record<EvalCategory, string>

function isProblem(r: EvalResult | undefined) {
  if (!r) return false
  return (
    r.error != null ||
    r.behavior_correct === false ||
    (r.answer_score != null && r.answer_score < 1) ||
    (r.context_score != null && r.context_score < 1) ||
    (r.grounded_score != null && r.grounded_score < 1)
  )
}

function changed(a: EvalResult, b: EvalResult | undefined) {
  if (!b) return true
  return (
    a.actual_behavior !== b.actual_behavior ||
    a.answer_score !== b.answer_score ||
    a.citation_hit !== b.citation_hit ||
    a.retrieval_rank !== b.retrieval_rank ||
    a.context_score !== b.context_score ||
    a.grounded_score !== b.grounded_score ||
    (a.error == null) !== (b.error == null)
  )
}

/** Every question's result, filterable by category; click a row for the answers. */
export function EvalResultsTable({ results, runLabel, compare }: Props) {
  const [category, setCategory] = useState<EvalCategory | 'all'>('all')
  const [problemsOnly, setProblemsOnly] = useState(false)
  const [changedOnly, setChangedOnly] = useState(false)
  const [open, setOpen] = useState<string | null>(null)

  const other = useMemo(() => new Map(compare?.results.map((r) => [r.key, r])), [compare])
  const ordered = useMemo(
    () =>
      [...results].sort(
        (a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) || a.key.localeCompare(b.key),
      ),
    [results],
  )
  const shown = ordered.filter(
    (r) =>
      (category === 'all' || r.category === category) &&
      (!problemsOnly || isProblem(r) || isProblem(other.get(r.key))) &&
      (!compare || !changedOnly || changed(r, other.get(r.key))),
  )
  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const r of results) map.set(r.category, (map.get(r.category) ?? 0) + 1)
    return map
  }, [results])

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-gray-100 px-5 py-3">
        <label className="flex items-center gap-2 text-sm text-gray-700">
          Category
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as EvalCategory | 'all')}
            className={controlClass}
          >
            <option value="all">All ({results.length})</option>
            {EVAL_CATEGORIES.filter((c) => counts.has(c.value)).map((c) => (
              <option key={c.value} value={c.value}>
                {c.label} ({counts.get(c.value)})
              </option>
            ))}
          </select>
        </label>
        <Toggle checked={problemsOnly} onChange={setProblemsOnly} label="Problems only" />
        {compare && <Toggle checked={changedOnly} onChange={setChangedOnly} label="Changed only" />}
        <span className="ml-auto text-xs text-gray-500">{shown.length} shown</span>
      </div>

      {shown.length === 0 ? (
        <EmptyState title="No questions match these filters">Choose another category or untick a filter.</EmptyState>
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="text-sm text-gray-600">
              <tr className="border-b border-gray-100">
                <th scope="col" className="py-2 pr-3 pl-5 font-medium">
                  Question
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Expected
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {compare ? runLabel : 'Got'}
                </th>
                {compare && (
                  <th scope="col" className="px-3 py-2 font-medium">
                    {compare.label}
                  </th>
                )}
                <th scope="col" className="py-2 pr-5 pl-3 text-right font-medium">
                  Time
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const b = other.get(r.key)
                const expanded = open === r.key
                return (
                  <Fragment key={r.key}>
                    <tr
                      className={`cursor-pointer border-b border-gray-50 align-top hover:bg-gray-50 ${expanded ? 'bg-gray-50' : ''}`}
                      onClick={() => setOpen(expanded ? null : r.key)}
                    >
                      <td className="py-3 pr-3 pl-5">
                        <button
                          type="button"
                          aria-expanded={expanded}
                          className="text-left focus-visible:outline-2 focus-visible:outline-chat-header"
                          onClick={(e) => {
                            e.stopPropagation()
                            setOpen(expanded ? null : r.key)
                          }}
                        >
                          <span
                            dir="auto"
                            className={`block text-gray-900 ${ARABIC_SCRIPT.test(r.question) ? 'font-urdu leading-loose' : 'font-medium'}`}
                          >
                            {r.question}
                          </span>
                        </button>
                        <span className="mt-0.5 block text-xs text-gray-500">
                          {CATEGORY_LABEL[r.category] ?? r.category}, {LANGUAGE_LABEL[r.language] ?? r.language}{' '}
                          <code className="text-[11px]">{r.key}</code>
                        </span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-gray-700">{BEHAVIOR_LABEL[r.expected_behavior]}</td>
                      <td className="px-3 py-3">
                        <Outcome result={r} />
                      </td>
                      {compare && (
                        <td className="px-3 py-3">{b ? <Outcome result={b} /> : <span className="text-xs text-gray-500">Not in this run</span>}</td>
                      )}
                      <td className="py-3 pr-5 pl-3 text-right whitespace-nowrap text-gray-600 tabular-nums">
                        {seconds(r.latency_ms)}
                        {compare && b && <span className="block text-xs text-gray-500">{seconds(b.latency_ms)}</span>}
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="border-b border-gray-100 bg-gray-50">
                        <td colSpan={compare ? 5 : 4} className="px-5 pt-1 pb-4">
                          <Details result={r} label={compare ? runLabel : undefined} />
                          {compare && b && <Details result={b} label={compare.label} />}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/** Behavior with a mark and a word; the judge's score and the citation under it. */
function Outcome({ result: r }: { result: EvalResult }) {
  if (r.error) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
        Error
      </span>
    )
  }
  const ok = r.behavior_correct === true
  return (
    <div className="flex flex-col gap-0.5">
      <span
        className={`inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${
          ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'
        }`}
      >
        <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d={ok ? 'm2.5 6.5 2.5 2.5 4.5-6' : 'm3 3 6 6m0-6-6 6'} />
        </svg>
        <span className="sr-only">{ok ? 'Correct:' : 'Wrong:'}</span>
        {r.actual_behavior ? BEHAVIOR_LABEL[r.actual_behavior] : '–'}
      </span>
      {(r.answer_score != null || r.citation_hit != null) && (
        <span className="text-xs whitespace-nowrap text-gray-500 tabular-nums">
          {r.answer_score != null && <>Score {r.answer_score.toFixed(1)}</>}
          {r.answer_score != null && r.citation_hit != null && ', '}
          {r.citation_hit != null && (r.citation_hit ? 'cited' : 'not cited')}
        </span>
      )}
      {(r.context_score != null || r.grounded_score != null) && (
        <span className="text-xs whitespace-nowrap text-gray-500 tabular-nums">
          {r.context_score != null && <>Retrieval {r.context_score.toFixed(1)}</>}
          {r.context_score != null && r.grounded_score != null && ', '}
          {r.grounded_score != null && <>grounded {r.grounded_score.toFixed(1)}</>}
        </span>
      )}
    </div>
  )
}

function Details({ result: r, label }: { result: EvalResult; label?: string }) {
  return (
    <div className="mt-3 grid items-start gap-3 text-sm sm:grid-cols-2">
      {label && <p className="text-xs font-semibold text-gray-600 sm:col-span-2">{label}</p>}
      <Field title="Assistant's reply">
        {r.error ? (
          <span className="text-amber-800">{r.error}</span>
        ) : (
          <span dir="auto" className={`whitespace-pre-wrap ${ARABIC_SCRIPT.test(r.actual_answer ?? '') ? 'font-urdu leading-loose' : ''}`}>
            {r.actual_answer || '–'}
          </span>
        )}
      </Field>
      <div className="flex flex-col gap-3">
        {r.expected_answer && (
          <Field title="Expected answer">
            <span dir="auto" className={ARABIC_SCRIPT.test(r.expected_answer) ? 'font-urdu leading-loose' : ''}>
              {r.expected_answer}
            </span>
          </Field>
        )}
        {r.judge_reason && <Field title="Judge, on the answer">{r.judge_reason}</Field>}
        {(r.context_reason || r.retrieval_rank != null) && (
          <Field title="Judge, on retrieval and grounding">
            {r.context_reason}
            {r.retrieval_rank != null && (
              <span className="block text-gray-500">
                {r.retrieval_rank === 0
                  ? 'No passage from the right document was retrieved.'
                  : `First passage from the right document: number ${r.retrieval_rank}.`}
              </span>
            )}
          </Field>
        )}
        {r.expected_document_title && <Field title="Should cite">{r.expected_document_title}</Field>}
      </div>
    </div>
  )
}

function Field({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-clay-surface px-3 py-2">
      <p className="text-xs font-medium text-gray-500">{title}</p>
      <div className="mt-1 text-gray-800">{children}</div>
    </div>
  )
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm text-gray-700">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 rounded border-gray-300 accent-chat-header"
      />
      {label}
    </label>
  )
}
