import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import {
  type AnswerStatus,
  type Citation,
  type ClinicInfo,
  type Intent,
  type Language,
  type StoredMessage,
  ChatStreamError,
  createSession,
  getClinic,
  getMessages,
  getSource,
  getSourceFile,
  sendChat,
  transcribeAudio,
} from '../api/patient'

/** sending (clock) → sent (one tick: server accepted it) → read (two ticks: answer started) */
export type Delivery = 'sending' | 'sent' | 'read' | 'failed'

export interface ChatMessage {
  key: string
  role: 'user' | 'assistant'
  content: string
  createdAt: Date
  delivery?: Delivery // user messages
  error?: ChatError // user messages that failed
  streaming?: boolean // assistant message still arriving
  answerStatus?: AnswerStatus | null
  intent?: Intent | null
  language?: Language | null
  citations?: Citation[]
}

/** Why a question failed. Shown in the chat's language (see chatText.errors). */
export interface ChatError {
  kind: 'network' | 'server' | 'timeout' | 'unavailable' | 'invalid'
  detail?: string // the server's own words (English), from an `error` event
}

export type LoadState = 'loading' | 'ready' | 'not_found' | 'offline'

const ANSWER_TIMEOUT_MS = 120_000
const tokenKey = (slug: string) => `clinic-chat:${slug}:session`

function readToken(slug: string): string | null {
  try {
    return localStorage.getItem(tokenKey(slug))
  } catch {
    return null // storage blocked (private mode on some browsers)
  }
}

function writeToken(slug: string, token: string | null) {
  try {
    if (token) localStorage.setItem(tokenKey(slug), token)
    else localStorage.removeItem(tokenKey(slug))
  } catch {
    // The chat still works for this page view without storage
  }
}

function fromStored(messages: StoredMessage[]): ChatMessage[] {
  return messages.map((m, i) => ({
    key: m.id,
    role: m.role,
    content: m.content,
    createdAt: new Date(m.created_at),
    delivery: m.role === 'user' ? (messages[i + 1]?.role === 'assistant' ? 'read' : 'sent') : undefined,
    answerStatus: m.answer_status,
    intent: m.intent,
    language: m.language,
    citations: m.citations,
  }))
}

function toChatError(error: unknown): ChatError {
  if (error instanceof ChatStreamError) return { kind: 'server', detail: error.message }
  if (error instanceof DOMException && error.name === 'TimeoutError') return { kind: 'timeout' }
  if (error instanceof ApiError) {
    if (error.status === 503) return { kind: 'unavailable' }
    if (error.status === 422) return { kind: 'invalid' }
    return { kind: 'server' }
  }
  return { kind: 'network' }
}

let counter = 0
const localKey = () => `local-${Date.now()}-${++counter}`

/**
 * The patient chat for one clinic: loads the clinic and, if this browser has a session,
 * its history; sends questions and streams the answers. The session is created on the
 * first message or voice note, so a visit that sends nothing stores nothing.
 *
 * Render the chat with key={slug}, so another clinic starts from fresh state.
 */
export function useChat(slug: string) {
  const [clinic, setClinic] = useState<ClinicInfo | null>(null)
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [busy, setBusy] = useState(false)
  const [reloadCount, setReloadCount] = useState(0)
  const inFlight = useRef<AbortController | null>(null)
  const newSession = useRef<Promise<string> | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller

    async function load() {
      try {
        setClinic(await getClinic(slug, signal))
      } catch (error) {
        if (signal.aborted) return
        setLoadState(error instanceof ApiError && error.status === 404 ? 'not_found' : 'offline')
        return
      }
      const token = readToken(slug)
      if (token) {
        try {
          setMessages(fromStored(await getMessages(slug, token, signal)))
        } catch (error) {
          if (signal.aborted) return
          if (error instanceof ApiError && (error.status === 401 || error.status === 404)) {
            writeToken(slug, null) // the session is gone (demo reset); start fresh on next send
          } else {
            setLoadState('offline')
            return
          }
        }
      }
      if (!signal.aborted) setLoadState('ready')
    }

    load()
    return () => {
      controller.abort()
      inFlight.current?.abort()
    }
  }, [slug, reloadCount])

  const update = useCallback((key: string, change: Partial<ChatMessage>) => {
    setMessages((list) => list.map((m) => (m.key === key ? { ...m, ...change } : m)))
  }, [])

  /**
   * Call the API with this browser's session, creating it if there is none. A stored session
   * that no longer exists is replaced, once. A message and a voice note sent at the same time
   * share the new session, so neither ends up in a conversation of its own.
   */
  const withSession = useCallback(
    async <T,>(call: (token: string) => Promise<T>): Promise<T> => {
      const getToken = async () => {
        const stored = readToken(slug)
        if (stored) return stored
        newSession.current ??= createSession(slug)
          .then(({ session_token }) => {
            writeToken(slug, session_token)
            return session_token
          })
          .finally(() => {
            newSession.current = null
          })
        return newSession.current
      }
      const token = await getToken()
      try {
        return await call(token)
      } catch (error) {
        const lostSession = error instanceof ApiError && (error.status === 401 || error.status === 404)
        if (!lostSession) throw error
        if (readToken(slug) === token) writeToken(slug, null)
        return call(await getToken())
      }
    },
    [slug],
  )

  const transcribe = useCallback(
    (audio: Blob, signal: AbortSignal) => withSession((token) => transcribeAudio(slug, token, audio, signal)),
    [slug, withSession],
  )

  // Not through withSession: a 404 here means "not your source", and must not reset the session
  const loadSource = useCallback(
    (messageId: string, documentId: string, signal: AbortSignal) =>
      getSource(slug, readToken(slug) ?? '', messageId, documentId, signal),
    [slug],
  )
  const loadSourceFile = useCallback(
    (messageId: string, documentId: string, signal: AbortSignal) =>
      getSourceFile(slug, readToken(slug) ?? '', messageId, documentId, signal),
    [slug],
  )

  const runTurn = useCallback(
    async (userKey: string, text: string) => {
      setBusy(true)
      update(userKey, { delivery: 'sending', error: undefined })
      const controller = new AbortController()
      inFlight.current = controller
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(ANSWER_TIMEOUT_MS)])
      let answerKey: string | null = null

      const ask = (token: string) =>
        sendChat(slug, token, text, {
          signal,
          onAccepted: () => update(userKey, { delivery: 'sent' }),
          onToken: (piece) => {
            if (answerKey === null) {
              const key = localKey()
              answerKey = key
              update(userKey, { delivery: 'read' })
              setMessages((list) => [
                ...list,
                { key, role: 'assistant', content: piece, createdAt: new Date(), streaming: true },
              ])
            } else {
              const key = answerKey
              setMessages((list) =>
                list.map((m) => (m.key === key ? { ...m, content: m.content + piece } : m)),
              )
            }
          },
        })

      try {
        const done = await withSession(ask)
        const answer: ChatMessage = {
          key: done.message_id,
          role: 'assistant',
          content: done.content,
          createdAt: new Date(),
          streaming: false,
          answerStatus: done.answer_status,
          intent: done.intent,
          language: done.language,
          citations: done.citations,
        }
        update(userKey, { delivery: 'read', language: done.language })
        setMessages((list) =>
          answerKey === null ? [...list, answer] : list.map((m) => (m.key === answerKey ? answer : m)),
        )
      } catch (error) {
        if (controller.signal.aborted) return // page closed or chat switched
        const failedKey = answerKey
        setMessages((list) =>
          list
            .filter((m) => m.key !== failedKey)
            .map((m) => (m.key === userKey ? { ...m, delivery: 'failed', error: toChatError(error) } : m)),
        )
      } finally {
        if (inFlight.current === controller) inFlight.current = null
        setBusy(false)
      }
    },
    [slug, update, withSession],
  )

  const send = useCallback(
    (raw: string) => {
      const text = raw.trim()
      if (!text || busy) return false
      const key = localKey()
      setMessages((list) => [
        ...list,
        { key, role: 'user', content: text, createdAt: new Date(), delivery: 'sending' },
      ])
      void runTurn(key, text)
      return true
    },
    [busy, runTurn],
  )

  const retry = useCallback(
    (key: string) => {
      if (busy) return
      const message = messages.find((m) => m.key === key)
      if (!message || message.delivery !== 'failed') return
      // Move the question to the end, where its answer will appear
      setMessages((list) => [
        ...list.filter((m) => m.key !== key),
        { ...message, createdAt: new Date(), delivery: 'sending', error: undefined },
      ])
      void runTurn(key, message.content)
    },
    [busy, messages, runTurn],
  )

  const reload = useCallback(() => {
    setLoadState('loading')
    setReloadCount((n) => n + 1)
  }, [])

  // Waiting for the first word of the answer: show the typing bubble
  const last = messages.at(-1)
  const waiting = busy && last?.role === 'user'

  return { clinic, loadState, messages, busy, waiting, send, retry, reload, transcribe, loadSource, loadSourceFile }
}
