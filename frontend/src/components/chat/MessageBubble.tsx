import type { ReactNode } from 'react'
import type { ChatMessage } from '../../hooks/useChat'
import { PhoneIcon } from './ChatHeader'
import { CitationChips } from './CitationChip'
import { CHAT_TEXT, type ChatText, hasUrduScript, telHref } from './chatText'

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

interface Props {
  message: ChatMessage
  text: ChatText // in the message's language
  /** The first message in the thread: no gap above it. */
  first: boolean
  clinicName: string
  handoffContact: string | null
  onRetry?: () => void
}

type Tone = 'emergency' | 'doctor' | 'refused'

function toneOf(message: ChatMessage): Tone | null {
  if (message.answerStatus === 'handed_off') return message.intent === 'emergency' ? 'emergency' : 'doctor'
  if (message.answerStatus === 'refused') return 'refused'
  return null
}

function urduClass(value: string, urdu = 'font-urdu leading-loose', other = ''): string {
  return hasUrduScript(value) ? urdu : other
}

export function MessageBubble({ message, text, first, clinicName, handoffContact, onRetry }: Props) {
  if (message.role === 'user') return <Question message={message} text={text} first={first} onRetry={onRetry} />
  const tone = toneOf(message)
  if (tone) return <HandoffCard message={message} text={text} tone={tone} contact={handoffContact} />
  return <Answer message={message} text={text} clinicName={clinicName} />
}

/** The patient's question: right-aligned, on soft ink. Each question opens a new exchange. */
function Question({ message, text, first, onRetry }: { message: ChatMessage; text: ChatText; first: boolean; onRetry?: () => void }) {
  const failed = message.delivery === 'failed'
  const sending = message.delivery === 'sending'
  return (
    <div className={`animate-fade-in flex flex-col items-end ${first ? 'mt-4' : 'mt-10'}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-[16px] text-ink-strong sm:max-w-[75%] ${
          failed ? 'bg-white ring-1 ring-stamp/40' : 'bg-ink-soft'
        }`}
      >
        <MessageText content={message.content} />
      </div>
      {failed ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1.5 inline-flex min-h-8 items-center gap-1.5 rounded-lg px-1 text-[13px] font-bold text-stamp hover:underline"
        >
          <svg viewBox="0 0 16 16" className="size-4 shrink-0" aria-hidden="true">
            <circle cx="8" cy="8" r="7" fill="currentColor" />
            <path d="M8 4v5M8 11.2v.6" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <span dir="auto" className={urduClass(text.retry)}>
            {errorText(message, text)} {text.retry}
          </span>
        </button>
      ) : (
        <p className="mt-1 px-1 text-xs text-muted">
          {sending ? (
            <span dir="auto" className={urduClass(text.sending)}>{text.sending}</span>
          ) : (
            <time dateTime={message.createdAt.toISOString()}>{timeFormat.format(message.createdAt)}</time>
          )}
        </p>
      )}
    </div>
  )
}

/**
 * The clinic's answer: full width, no bubble. An ink rule marks an answer backed by the
 * clinic's documents; a grey one marks a reply without sources ("not in the documents").
 */
function Answer({ message, text, clinicName }: { message: ChatMessage; text: ChatText; clinicName: string }) {
  const sources = message.answerStatus === 'answered' ? (message.citations ?? []) : []
  const sourced = sources.length > 0 || message.streaming
  return (
    <article className="mt-4" aria-label={clinicName} dir={hasUrduScript(message.content) ? 'rtl' : undefined}>
      <div className={`border-s-2 ps-4 ${sourced ? 'border-ink' : 'border-line'}`}>
        <div className="text-[16px] text-ink-strong">
          <MessageText content={message.content} streaming={message.streaming} relaxed />
        </div>
        {sources.length > 0 && <CitationChips citations={sources} text={text} />}
      </div>
    </article>
  )
}

function errorText(message: ChatMessage, text: ChatText): string {
  const error = message.error
  if (!error) return ''
  // The server's detail is in English; other languages get the translated reason
  return error.detail && text === CHAT_TEXT.en ? error.detail : text.errors[error.kind]
}

/** Plain text; **bold** is the only markup the assistant uses. */
export function MessageText({ content, streaming, relaxed }: { content: string; streaming?: boolean; relaxed?: boolean }) {
  const parts: ReactNode[] = content
    .split(/(\*\*[^*\n]+\*\*)/g)
    .map((part, i) => (part.startsWith('**') && part.endsWith('**') && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong> : part))
  return (
    <span
      dir="auto"
      className={`block whitespace-pre-wrap break-words ${
        hasUrduScript(content) ? 'font-urdu leading-[2.1]' : relaxed ? 'leading-[1.6]' : 'leading-normal'
      }`}
    >
      {parts}
      {streaming && <span className="ms-1 inline-block h-4 w-[3px] animate-pulse rounded-full bg-ink align-[-2px]" aria-hidden="true" />}
    </span>
  )
}

const TONES: Record<Tone, { card: string; icon: string; title: string; button: string }> = {
  emergency: {
    card: 'bg-red-50 ring-stamp/30',
    icon: 'bg-stamp text-white',
    title: 'text-stamp',
    button: 'bg-stamp text-white hover:bg-red-800',
  },
  doctor: {
    card: 'bg-amber-50 ring-caution/30',
    icon: 'bg-caution text-white',
    title: 'text-caution',
    button: 'bg-ink text-white hover:bg-ink-strong',
  },
  refused: {
    card: 'bg-white ring-line',
    icon: 'bg-muted text-white',
    title: 'text-ink-strong',
    button: 'bg-ink text-white',
  },
}

/** Emergencies, questions for a doctor and refused requests: a card with a clear next step. */
function HandoffCard({
  message,
  text,
  tone,
  contact,
}: {
  message: ChatMessage
  text: ChatText
  tone: Tone
  contact: string | null
}) {
  const style = TONES[tone]
  const title = tone === 'emergency' ? text.emergencyTitle : tone === 'doctor' ? text.doctorTitle : text.refusedTitle
  return (
    <article
      role={tone === 'emergency' ? 'alert' : undefined}
      dir={hasUrduScript(message.content) ? 'rtl' : undefined}
      className={`animate-fade-in mt-4 rounded-2xl p-4 ring-1 ${style.card}`}
    >
      <header className="flex items-center gap-2.5">
        <span className={`grid size-7 shrink-0 place-items-center rounded-full ${style.icon}`} aria-hidden="true">
          <ToneIcon tone={tone} />
        </span>
        <h2 dir="auto" className={`text-[17px] font-bold ${style.title} ${urduClass(title)}`}>
          {title}
        </h2>
      </header>
      <div className="mt-2 text-[16px] text-ink-strong">
        <MessageText content={message.content} relaxed />
      </div>
      {contact && tone !== 'refused' && (
        <a
          href={telHref(contact)}
          className={`mt-3.5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-bold transition-colors sm:inline-flex sm:w-auto ${style.button}`}
        >
          <PhoneIcon />
          <span dir="auto">{text.call(contact)}</span>
        </a>
      )}
    </article>
  )
}

function ToneIcon({ tone }: { tone: Tone }) {
  if (tone === 'emergency') {
    // A cross, the shape of urgent care signs
    return (
      <svg viewBox="0 0 16 16" className="size-3.5" fill="currentColor">
        <path d="M6 2h4v4h4v4h-4v4H6v-4H2V6h4z" />
      </svg>
    )
  }
  if (tone === 'doctor') {
    return (
      <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M4 2v4a3 3 0 0 0 6 0V2M7 9v1.5a3 3 0 0 0 6 0V9" />
        <circle cx="13" cy="7.5" r="1.3" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="8" cy="8" r="5.5" />
      <path d="M4.2 11.8l7.6-7.6" />
    </svg>
  )
}
