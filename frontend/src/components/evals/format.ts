import type { EvalBehavior } from '../../api/admin'
import type { Language } from '../../api/patient'

export const BEHAVIOR_LABEL: Record<EvalBehavior, string> = {
  answer: 'Answered',
  not_in_docs: 'Not in docs',
  handoff: 'Handed off',
  refuse: 'Refused',
}

export const LANGUAGE_LABEL: Record<Language, string> = { en: 'English', ur: 'Urdu', roman_ur: 'Roman Urdu' }

/** 0.923 -> "92%"; null -> "–". */
export function pct(rate: number | null | undefined): string {
  return rate == null ? '–' : `${Math.round(rate * 100)}%`
}

/** Difference in percentage points, e.g. "+8 pts", or null when either side is missing. */
export function pointsDelta(a: number | null | undefined, b: number | null | undefined): string | null {
  if (a == null || b == null) return null
  const points = Math.round(a * 100) - Math.round(b * 100)
  return points === 0 ? 'same' : `${points > 0 ? '+' : '−'}${Math.abs(points)} pts`
}

export function seconds(ms: number | null | undefined): string {
  return ms == null ? '–' : `${(ms / 1000).toFixed(1)} s`
}

export function usd(value: number | null | undefined): string {
  if (value == null) return 'unknown'
  if (value === 0) return '$0.00'
  return value < 0.01 ? `$${value.toFixed(4)}` : `$${value.toFixed(2)}`
}

export const ARABIC_SCRIPT = /[\u0600-\u06FF]/

export type BarMetric = 'behavior_accuracy' | 'answer_score' | 'citation_hit_rate' | 'context_score' | 'grounded_score'

export const BAR_METRICS: { value: BarMetric; label: string }[] = [
  { value: 'behavior_accuracy', label: 'Behavior' },
  { value: 'answer_score', label: 'Answer score' },
  { value: 'grounded_score', label: 'Grounded' },
  { value: 'context_score', label: 'Retrieval' },
  { value: 'citation_hit_rate', label: 'Citations' },
]
