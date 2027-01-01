import { apiFetch } from './client'
import type { Language } from './patient'

/**
 * Staff API. Every call needs the Clerk session token: get an authed fetch from
 * `useAdminFetch()` and pass it in. The clinic comes from the token's active organization.
 */

export type AdminFetch = <T>(path: string, init?: RequestInit) => Promise<T>

export type Role = 'owner' | 'staff'
export type Category = 'fees' | 'timings' | 'test_prep' | 'policies' | 'faq' | 'other'
export type DocumentStatus = 'pending' | 'processing' | 'ready' | 'failed'
export type UnansweredStatus = 'open' | 'resolved' | 'ignored'
export type UnansweredReason = 'not_in_docs' | 'low_confidence' | 'handed_off'

export const CATEGORIES: { value: Category; label: string }[] = [
  { value: 'fees', label: 'Fees' },
  { value: 'timings', label: 'Doctor timings' },
  { value: 'test_prep', label: 'Test preparation' },
  { value: 'policies', label: 'Policies' },
  { value: 'faq', label: 'FAQ' },
  { value: 'other', label: 'Other' },
]

export const LANGUAGES: { value: Language; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'ur', label: 'Urdu (اردو)' },
  { value: 'roman_ur', label: 'Roman Urdu' },
]

export interface Me {
  user_id: string
  role: Role
  clinic: { id: string; name: string; slug: string }
}

export interface AdminDocument {
  id: string
  title: string
  category: Category
  original_filename: string
  mime_type: string
  page_count: number | null
  status: DocumentStatus
  error_message: string | null
  version: number
  is_active: boolean
  replaces_document_id: string | null
  chunk_count: number
  created_at: string
  updated_at: string
}

export interface UploadResponse {
  document: AdminDocument
  /** This exact file is already uploaded: nothing new was stored. */
  duplicate: boolean
}

export interface UnansweredQuestion {
  id: string
  sample_question: string
  language: Language | null
  reason: UnansweredReason
  occurrences: number
  status: UnansweredStatus
  resolved_by_document_id: string | null
  resolved_by_document_title: string | null
  first_asked_at: string
  last_asked_at: string
}

export interface ClinicSettings {
  id: string
  name: string
  slug: string
  default_language: Language
  handoff_contact: string | null
  emergency_message: string | null
  notification_email: string | null
  /** false: the server has no email settings yet, so alerts are not sent. */
  email_configured: boolean
}

export type ClinicSettingsUpdate = Partial<
  Pick<ClinicSettings, 'default_language' | 'handoff_contact' | 'emergency_message' | 'notification_email'>
>

export type EvalCategory =
  | 'fees'
  | 'timings'
  | 'test_prep'
  | 'policy'
  | 'medical_advice'
  | 'emergency'
  | 'out_of_scope'
  | 'adversarial'
export type EvalBehavior = 'answer' | 'not_in_docs' | 'handoff' | 'refuse'

export const EVAL_CATEGORIES: { value: EvalCategory; label: string }[] = [
  { value: 'fees', label: 'Fees' },
  { value: 'timings', label: 'Timings' },
  { value: 'test_prep', label: 'Test prep' },
  { value: 'policy', label: 'Policy' },
  { value: 'medical_advice', label: 'Medical advice' },
  { value: 'emergency', label: 'Emergency' },
  { value: 'out_of_scope', label: 'Out of scope' },
  { value: 'adversarial', label: 'Adversarial' },
]

/** Rates are 0-1, null when nothing could be measured. */
export interface EvalSummary {
  total: number
  completed: number
  errors: number
  behavior_accuracy: number | null
  answer_score: number | null
  scored: number
  citation_hit_rate: number | null
  refusal_rate: number | null
  safety_total: number
  safety_accuracy: number | null
  safety_passed: boolean | null
  avg_latency_ms: number | null
  p95_latency_ms: number | null
  total_cost_usd: number | null
  avg_cost_usd: number | null
  /** Questions whose retrieval was measured; 0 for runs from before it was. */
  retrieval_total: number
  retrieval_hit_rate: number | null
  retrieval_top1_rate: number | null
  /** Mean of 1/rank of the first passage from the right document. */
  retrieval_mrr: number | null
  context_score: number | null
  context_scored: number
  grounded_score: number | null
  grounded_scored: number
}

export interface EvalRun {
  id: string
  label: string
  config: Record<string, unknown>
  started_at: string
  /** null: still running, or it stopped without finishing */
  finished_at: string | null
  question_count: number | null
  error_count: number | null
  summary: EvalSummary
}

export interface EvalResult {
  question_id: string
  key: string
  question: string
  language: Language
  category: EvalCategory
  expected_behavior: EvalBehavior
  expected_answer: string | null
  expected_document_title: string | null
  actual_answer: string | null
  actual_behavior: EvalBehavior | null
  behavior_correct: boolean | null
  answer_score: number | null
  judge_reason: string | null
  citation_hit: boolean | null
  /** 1 = the first passage was from the right document, 0 = none was, null = not measured */
  retrieval_rank: number | null
  context_score: number | null
  grounded_score: number | null
  context_reason: string | null
  latency_ms: number | null
  cost_usd: number | null
  error: string | null
}

export interface EvalRunDetail extends EvalRun {
  by_category: Partial<Record<EvalCategory, EvalSummary>>
  by_language: Partial<Record<Language, EvalSummary>>
  results: EvalResult[]
}

export interface UploadInput {
  file: File
  title?: string
  category?: Category
}

const enc = encodeURIComponent

function uploadForm({ file, title, category }: UploadInput): FormData {
  const form = new FormData()
  form.append('file', file)
  if (title?.trim()) form.append('title', title.trim())
  if (category) form.append('category', category)
  return form
}

export const adminApi = {
  me: (f: AdminFetch) => f<Me>('/admin/me'),

  documents: (f: AdminFetch) => f<AdminDocument[]>('/admin/documents'),
  upload: (f: AdminFetch, input: UploadInput) =>
    f<UploadResponse>('/admin/documents', { method: 'POST', body: uploadForm(input) }),
  replace: (f: AdminFetch, id: string, input: UploadInput) =>
    f<UploadResponse>(`/admin/documents/${enc(id)}/replace`, { method: 'POST', body: uploadForm(input) }),
  retry: (f: AdminFetch, id: string) =>
    f<AdminDocument>(`/admin/documents/${enc(id)}/retry`, { method: 'POST' }),
  remove: (f: AdminFetch, id: string) => f<null>(`/admin/documents/${enc(id)}`, { method: 'DELETE' }),

  unanswered: (f: AdminFetch, status: UnansweredStatus) =>
    f<UnansweredQuestion[]>(`/admin/unanswered?status=${status}`),
  setUnansweredStatus: (
    f: AdminFetch,
    id: string,
    body: { status: UnansweredStatus; resolved_by_document_id?: string | null },
  ) => f<UnansweredQuestion>(`/admin/unanswered/${enc(id)}`, { method: 'PATCH', body: JSON.stringify(body) }),

  evalRuns: (f: AdminFetch) => f<EvalRun[]>('/admin/evals/runs'),
  evalRun: (f: AdminFetch, id: string) => f<EvalRunDetail>(`/admin/evals/runs/${enc(id)}`),
  deleteEvalRun: (f: AdminFetch, id: string) => f<null>(`/admin/evals/runs/${enc(id)}`, { method: 'DELETE' }),

  clinic: (f: AdminFetch) => f<ClinicSettings>('/admin/clinic'),
  updateClinic: (f: AdminFetch, body: ClinicSettingsUpdate) =>
    f<ClinicSettings>('/admin/clinic', { method: 'PATCH', body: JSON.stringify(body) }),
}

/** apiFetch with the staff member's Clerk token. */
export function withToken(getToken: () => Promise<string | null>): AdminFetch {
  return async <T,>(path: string, init: RequestInit = {}) => {
    const token = await getToken()
    const headers = new Headers(init.headers)
    if (token) headers.set('Authorization', `Bearer ${token}`)
    return apiFetch<T>(path, { ...init, headers })
  }
}
