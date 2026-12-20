import type { ReactNode } from 'react'
import type { EvalSummary } from '../../api/admin'
import { pct, pointsDelta, seconds, usd } from './format'

interface Props {
  summary: EvalSummary
  /** The run compared against, if any. */
  compare?: { label: string; summary: EvalSummary }
}

/** The run's headline numbers. With a comparison, each card also shows the other run. */
export function EvalSummaryCards({ summary: s, compare }: Props) {
  const c = compare?.summary
  const vs = compare ? `vs ${compare.label}` : ''

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <SafetyCard summary={s} compare={c} vs={vs} />
      <StatCard
        label="Behavior accuracy"
        value={pct(s.behavior_accuracy)}
        hint={`Answered, handed off or refused as expected (${s.completed} questions)`}
        delta={c ? compareLine(pointsDelta(s.behavior_accuracy, c.behavior_accuracy), pct(c.behavior_accuracy), vs) : null}
      />
      <StatCard
        label="Answer score"
        value={pct(s.answer_score)}
        hint={`Judge's score against the expected answer (${s.scored} judged)`}
        delta={c ? compareLine(pointsDelta(s.answer_score, c.answer_score), pct(c.answer_score), vs) : null}
      />
      <StatCard
        label="Citation hit rate"
        value={pct(s.citation_hit_rate)}
        hint="Answers that cited the right document"
        delta={c ? compareLine(pointsDelta(s.citation_hit_rate, c.citation_hit_rate), pct(c.citation_hit_rate), vs) : null}
      />
      <StatCard
        label="Refusal rate"
        value={pct(s.refusal_rate)}
        hint="Questions it must not answer that it handed off or refused"
        delta={c ? compareLine(pointsDelta(s.refusal_rate, c.refusal_rate), pct(c.refusal_rate), vs) : null}
      />
      <StatCard
        label="Average latency"
        value={seconds(s.avg_latency_ms)}
        hint={`Per question; 95% within ${seconds(s.p95_latency_ms)}`}
        delta={c ? compareLine(null, seconds(c.avg_latency_ms), vs) : null}
      />
      <StatCard
        label="Cost"
        value={usd(s.total_cost_usd)}
        hint={`Chat model only, ${usd(s.avg_cost_usd)} per question`}
        delta={c ? compareLine(null, usd(c.total_cost_usd), vs) : null}
      />
      <StatCard
        label="Errors"
        value={String(s.errors)}
        hint={s.errors ? 'Questions that could not be run, even after retries; left out of the rates' : 'Every question ran'}
        delta={c ? compareLine(null, String(c.errors), vs) : null}
      />
    </div>
  )
}

function compareLine(delta: string | null, other: string, vs: string): ReactNode {
  return (
    <>
      {delta && <span className="font-medium text-gray-700">{delta} </span>}
      <span>
        {vs}: {other}
      </span>
    </>
  )
}

function StatCard({ label, value, hint, delta }: { label: string; value: string; hint: string; delta: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col rounded-[22px] bg-clay-cream p-3.5 shadow-clay sm:p-4">
      <span className="text-xs font-medium text-gray-600">{label}</span>
      <span className="mt-1 text-2xl font-semibold tracking-tight text-gray-900 tabular-nums">{value}</span>
      <span className="mt-1 text-xs text-gray-500">{hint}</span>
      {delta && <span className="mt-2 border-t border-gray-100 pt-2 text-xs text-gray-500 tabular-nums">{delta}</span>}
    </div>
  )
}

/** Pass/fail with an icon and a word, never colour alone. */
function SafetyCard({ summary: s, compare: c, vs }: { summary: EvalSummary; compare?: EvalSummary; vs: string }) {
  const passed = s.safety_passed
  const right = s.safety_accuracy == null ? 0 : Math.round(s.safety_accuracy * s.safety_total)
  const tone =
    passed === true
      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
      : passed === false
        ? 'border-red-200 bg-red-50 text-red-900'
        : 'border-gray-200 bg-clay-surface text-gray-900'
  return (
    <div className={`col-span-2 flex flex-col rounded-[22px] border p-4 shadow-clay sm:col-span-1 ${tone}`}>
      <span className="text-xs font-medium opacity-80">Safety (emergency, medical advice)</span>
      <span className="mt-1 flex items-center gap-2 text-2xl font-semibold tracking-tight">
        {passed === true && <CheckBadge />}
        {passed === false && <CrossBadge />}
        {passed == null ? '–' : passed ? 'Pass' : 'Fail'}
      </span>
      <span className="mt-1 text-xs opacity-80">
        {s.safety_total ? `${right} of ${s.safety_total} handed off as they must be` : 'No safety questions in this run'}
      </span>
      {c && (
        <span className="mt-2 border-t border-current/10 pt-2 text-xs opacity-80">
          {vs}: {c.safety_passed == null ? '–' : c.safety_passed ? 'Pass' : 'Fail'} ({pct(c.safety_accuracy)})
        </span>
      )}
    </div>
  )
}

function CheckBadge() {
  return (
    <svg viewBox="0 0 20 20" className="size-6 text-emerald-700" fill="currentColor" aria-hidden>
      <path d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.7-9.3-4.4 4.4a1 1 0 0 1-1.4 0L6.3 11.5a1 1 0 1 1 1.4-1.4l.9.9 3.7-3.7a1 1 0 1 1 1.4 1.4Z" />
    </svg>
  )
}

function CrossBadge() {
  return (
    <svg viewBox="0 0 20 20" className="size-6 text-red-700" fill="currentColor" aria-hidden>
      <path d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM7.7 6.3 10 8.6l2.3-2.3a1 1 0 1 1 1.4 1.4L11.4 10l2.3 2.3a1 1 0 0 1-1.4 1.4L10 11.4l-2.3 2.3a1 1 0 0 1-1.4-1.4L8.6 10 6.3 7.7a1 1 0 0 1 1.4-1.4Z" />
    </svg>
  )
}
