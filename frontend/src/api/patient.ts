import { API_URL, ApiError, NGROK_HEADERS, apiFetch, apiFetchBlob } from './client'
import { readSse } from './sse'

/** Patient API: the clinic comes from the URL slug, the conversation from X-Session-Token. */

export type Language = 'en' | 'ur' | 'roman_ur'
export type AnswerStatus = 'answered' | 'not_in_docs' | 'handed_off' | 'refused'
export type Intent = 'info' | 'booking' | 'medical_advice' | 'emergency' | 'smalltalk' | 'unknown'

export interface ClinicInfo {
  name: string
  slug: string
  default_language: string
  handoff_contact: string | null
}

export interface Citation {
  rank: number
  chunk_id: string
  document_id: string
  document_title: string
  page_number: number | null
  section_title: string | null
}

/** A cited document, opened from an answer. */
export interface SourceDetail {
  document_id: string
  document_title: string
  original_filename: string
  mime_type: string
  /** Only the parts this answer was written from, best first. */
  passages: { chunk_id: string; page_number: number | null; section_title: string | null; content: string }[]
}

export interface StoredMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  created_at: string
  answer_status: AnswerStatus | null
  intent: Intent | null
  language: Language | null
  citations: Citation[]
}

export interface ChatDone {
  message_id: string
  answer_status: AnswerStatus
  intent: Intent | null
  language: Language | null
  content: string
  citations: Citation[]
}

const enc = encodeURIComponent

export function getClinic(slug: string, signal?: AbortSignal) {
  return apiFetch<ClinicInfo>(`/c/${enc(slug)}`, { signal })
}

export function createSession(slug: string) {
  return apiFetch<{ session_token: string; conversation_id: string }>(`/c/${enc(slug)}/sessions`, {
    method: 'POST',
  })
}

export function getMessages(slug: string, token: string, signal?: AbortSignal) {
  return apiFetch<StoredMessage[]>(`/c/${enc(slug)}/messages`, {
    headers: { 'X-Session-Token': token },
    signal,
  })
}

const sourcePath = (slug: string, messageId: string, documentId: string) =>
  `/c/${enc(slug)}/messages/${enc(messageId)}/sources/${enc(documentId)}`

/** 404: not a source of this session's answers. 410: the clinic removed or replaced it. */
export function getSource(slug: string, token: string, messageId: string, documentId: string, signal?: AbortSignal) {
  return apiFetch<SourceDetail>(sourcePath(slug, messageId, documentId), {
    headers: { 'X-Session-Token': token },
    signal,
  })
}

export function getSourceFile(slug: string, token: string, messageId: string, documentId: string, signal?: AbortSignal) {
  return apiFetchBlob(`${sourcePath(slug, messageId, documentId)}/file`, {
    headers: { 'X-Session-Token': token },
    signal,
  })
}

/** What was said in a voice note, or "" if nobody spoke. The audio is the body itself, not a form. */
export async function transcribeAudio(slug: string, token: string, audio: Blob, signal?: AbortSignal) {
  const { text } = await apiFetch<{ text: string }>(`/c/${enc(slug)}/transcribe`, {
    method: 'POST',
    headers: { 'X-Session-Token': token, 'Content-Type': audio.type },
    body: audio,
    signal,
  })
  return text
}

/** The answer could not be produced. `detail` is safe to show to the patient. */
export class ChatStreamError extends Error {}

interface StreamHandlers {
  /** The server accepted the question (response headers arrived). */
  onAccepted?: () => void
  onToken: (text: string) => void
  signal?: AbortSignal
}

/**
 * Ask one question. Streams `token` events to onToken and resolves with the `done` event.
 * Throws ApiError for an HTTP error (401/404 session, 422, 503) and ChatStreamError for an
 * `error` event or a stream that ends without `done`.
 */
export async function sendChat(
  slug: string,
  token: string,
  message: string,
  { onAccepted, onToken, signal }: StreamHandlers,
): Promise<ChatDone> {
  const response = await fetch(`${API_URL}/c/${enc(slug)}/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      'X-Session-Token': token,
      ...NGROK_HEADERS,
    },
    body: JSON.stringify({ message }),
    signal,
  })

  if (!response.ok || !response.body) {
    const body = await response.json().catch(() => null)
    const detail = typeof body?.detail === 'string' ? body.detail : `Request failed (${response.status})`
    throw new ApiError(response.status, detail)
  }
  onAccepted?.()

  for await (const { event, data } of readSse(response.body)) {
    const payload = JSON.parse(data)
    if (event === 'token') onToken(payload.text)
    else if (event === 'done') return payload as ChatDone
    else if (event === 'error') throw new ChatStreamError(payload.detail)
  }
  throw new ChatStreamError('The connection closed before the answer finished. Please try again.')
}
