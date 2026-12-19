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
}

export type ClinicSettingsUpdate = Partial<
  Pick<ClinicSettings, 'default_language' | 'handoff_contact' | 'emergency_message'>
>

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
