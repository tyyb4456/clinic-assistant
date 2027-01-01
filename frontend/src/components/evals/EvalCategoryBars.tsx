import type { EvalSummary } from '../../api/admin'
import { pct, type BarMetric } from './format'

export interface BarGroup {
  key: string
  label: string
}

export interface BarSeries {
  label: string
  groups: Partial<Record<string, EvalSummary>>
}

interface Props {
  groups: BarGroup[]
  metric: BarMetric
  run: BarSeries
  compare?: BarSeries
  view: 'chart' | 'table'
}

/**
 * One row per group (category or language): a bar for the run and, when comparing, a
 * second bar for the other run. Hand-written: 0-100% on one shared scale, 10px bars with a
 * rounded end, the value at the tip, and a 2px gap between a pair. The table view shows
 * the same numbers.
 */
export function EvalCategoryBars({ groups, metric, run, compare, view }: Props) {
  const series = compare ? [run, compare] : [run]

  if (view === 'table') {
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-gray-500">
            <tr className="border-b border-gray-100">
              <th scope="col" className="py-2 pr-4 font-medium">
                Group
              </th>
              {series.map((s, i) => (
                <th key={i} scope="col" className="py-2 pr-4 text-right font-medium">
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.key} className="border-b border-gray-50 last:border-0">
                <th scope="row" className="py-2 pr-4 font-normal text-gray-800">
                  {g.label}
                </th>
                {series.map((s, i) => {
                  const summary = s.groups[g.key]
                  return (
                    <td key={i} className="py-2 pr-4 text-right text-gray-800 tabular-nums">
                      {pct(summary?.[metric])} <span className="text-xs text-gray-500">{countNote(summary, metric)}</span>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <div>
      {compare && (
        <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-gray-600" aria-hidden>
          <LegendItem className="bg-chat-send" label={run.label} />
          <LegendItem className="bg-compare" label={compare.label} />
        </div>
      )}
      <ul className="flex flex-col gap-3">
        {groups.map((g) => (
          <li key={g.key} className="grid grid-cols-[7.5rem_1fr] items-center gap-3 sm:grid-cols-[9rem_1fr]">
            <span className="truncate text-sm text-gray-700">{g.label}</span>
            <div className="flex flex-col gap-0.5">
              {series.map((s, i) => (
                <Bar
                  key={i}
                  value={s.groups[g.key]?.[metric] ?? null}
                  note={countNote(s.groups[g.key], metric)}
                  className={i === 0 ? 'bg-chat-send' : 'bg-compare'}
                  name={`${g.label}, ${s.label}`}
                />
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Bar({ value, note, className, name }: { value: number | null; note: string; className: string; name: string }) {
  const label = value == null ? 'not measured' : `${pct(value)} ${note}`.trim()
  return (
    <div className="flex h-3.5 items-center gap-2" title={`${name}: ${label}`} role="img" aria-label={`${name}: ${label}`}>
      <div className="relative h-2.5 flex-1">
        {/* Faint track so 0% and "not measured" still read as a row */}
        <div className="absolute inset-0 rounded-r bg-gray-100" />
        {value != null && value > 0 && (
          <div className={`absolute inset-y-0 left-0 rounded-r ${className}`} style={{ width: `${value * 100}%` }} />
        )}
      </div>
      <span className="w-20 shrink-0 text-xs text-gray-700 tabular-nums">
        {value == null ? '–' : pct(value)} <span className="text-gray-500">{note}</span>
      </span>
    </div>
  )
}

function LegendItem({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`h-2.5 w-4 rounded-r ${className}`} />
      {label}
    </span>
  )
}

/** "(11/12)": how many questions the rate is out of, where that can be counted. */
function countNote(summary: EvalSummary | undefined, metric: BarMetric): string {
  if (!summary) return ''
  if (metric === 'behavior_accuracy' && summary.behavior_accuracy != null) {
    return `(${Math.round(summary.behavior_accuracy * summary.completed)}/${summary.completed})`
  }
  if (metric === 'answer_score' && summary.scored) return `(n ${summary.scored})`
  if (metric === 'context_score' && summary.context_scored) return `(n ${summary.context_scored})`
  if (metric === 'grounded_score' && summary.grounded_scored) return `(n ${summary.grounded_scored})`
  return ''
}
