import type { ReactNode } from 'react'
import type { ChatMessage, Delivery } from '../../hooks/useChat'
import { CitationChips } from './CitationChip'
import { CHAT_TEXT, type ChatText, hasUrduScript } from './chatText'

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

interface Props {
  message: ChatMessage
  text: ChatText // in the message's language
  /** First of a run of messages from the same side: draws the bubble's tail. */
  tail: boolean
  handoffContact: string | null
  onRetry?: () => void
}

type Tone = 'emergency' | 'doctor' | 'refused'

function toneOf(message: ChatMessage): Tone | null {
  if (message.answerStatus === 'handed_off') return message.intent === 'emergency' ? 'emergency' : 'doctor'
  if (message.answerStatus === 'refused') return 'refused'
  return null
}

export function MessageBubble({ message, text, tail, handoffContact, onRetry }: Props) {
  const outgoing = message.role === 'user'
  const tone = outgoing ? null : toneOf(message)
  if (tone) return <HandoffCard message={message} text={text} tone={tone} contact={handoffContact} />

  const failed = message.delivery === 'failed'
  const sources = !outgoing && message.answerStatus === 'answered' ? (message.citations ?? []) : []
  // With sources, the time goes on its own row under them; otherwise it floats after the text
  const meta = (
    <span
      className={`inline-flex items-center gap-0.5 text-[11px] leading-none text-gray-500 select-none ${
        sources.length ? '' : 'float-end ms-2 mt-1.5 -mb-1'
      }`}
    >
      <time dateTime={message.createdAt.toISOString()}>{timeFormat.format(message.createdAt)}</time>
      {outgoing && <Ticks delivery={message.delivery ?? 'sent'} />}
    </span>
  )

  return (
    <div className={`flex flex-col ${outgoing ? 'items-end' : 'items-start'} ${tail ? 'mt-2' : 'mt-0.5'}`}>
      <div
        className={`relative max-w-[85%] rounded-lg px-2.5 pt-1.5 pb-2 text-[15px] text-gray-900 shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] sm:max-w-[70%] ${
          outgoing ? 'bg-bubble-out' : 'bg-white'
        } ${tail ? (outgoing ? 'rounded-se-none' : 'rounded-ss-none') : ''}`}
      >
        {tail && <Tail outgoing={outgoing} />}
        <MessageText content={message.content} streaming={message.streaming} />
        {sources.length ? (
          <>
            <CitationChips citations={sources} text={text} />
            <div className="mt-1 -mb-0.5 flex justify-end">{meta}</div>
          </>
        ) : (
          meta
        )}
      </div>
      {failed && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 inline-flex items-center gap-1.5 rounded px-1 text-xs font-medium text-red-700 hover:underline"
        >
          <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
            <circle cx="8" cy="8" r="7" fill="currentColor" />
            <path d="M8 4v5M8 11.2v.6" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <span dir="auto" className={hasUrduScript(text.retry) ? 'font-urdu leading-loose' : ''}>
            {errorText(message, text)} {text.retry}
          </span>
        </button>
      )}
    </div>
  )
}

function errorText(message: ChatMessage, text: ChatText): string {
  const error = message.error
  if (!error) return ''
  // The server's detail is in English; other languages get the translated reason
  return error.detail && text === CHAT_TEXT.en ? error.detail : text.errors[error.kind]
}

/** Plain text; **bold** is the only markup the assistant uses. */
export function MessageText({ content, streaming }: { content: string; streaming?: boolean }) {
  const parts: ReactNode[] = content
    .split(/(\*\*[^*\n]+\*\*)/g)
    .map((part, i) => (part.startsWith('**') && part.endsWith('**') && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong> : part))
  return (
    <span
      dir="auto"
      className={`block whitespace-pre-wrap break-words ${hasUrduScript(content) ? 'font-urdu text-base leading-[2.1]' : 'leading-snug'}`}
    >
      {parts}
      {streaming && <span className="ms-0.5 inline-block h-3.5 w-1.5 animate-pulse rounded-sm bg-gray-400 align-middle" aria-hidden="true" />}
    </span>
  )
}

const TONES: Record<Tone, { card: string; icon: string; title: string; button: string }> = {
  emergency: {
    card: 'bg-red-50 ring-red-300 border-s-red-600',
    icon: 'bg-red-600 text-white',
    title: 'text-red-800',
    button: 'bg-red-600 text-white hover:bg-red-700',
  },
  doctor: {
    card: 'bg-amber-50 ring-amber-300 border-s-amber-500',
    icon: 'bg-amber-500 text-white',
    title: 'text-amber-900',
    button: 'bg-amber-600 text-white hover:bg-amber-700',
  },
  refused: {
    card: 'bg-white ring-gray-300 border-s-gray-400',
    icon: 'bg-gray-500 text-white',
    title: 'text-gray-700',
    button: 'bg-gray-700 text-white hover:bg-gray-800',
  },
}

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
    <div className="mt-2 flex justify-start">
      <article
        role={tone === 'emergency' ? 'alert' : undefined}
        className={`w-[85%] rounded-lg border-s-4 p-3 shadow-sm ring-1 sm:w-[70%] ${style.card}`}
      >
        <header className="mb-1.5 flex items-center gap-2">
          <span className={`grid size-6 shrink-0 place-items-center rounded-full ${style.icon}`} aria-hidden="true">
            <ToneIcon tone={tone} />
          </span>
          <h2 dir="auto" className={`text-sm font-semibold ${style.title} ${hasUrduScript(title) ? 'font-urdu leading-loose' : ''}`}>
            {title}
          </h2>
        </header>
        <div className="text-[15px] text-gray-900">
          <MessageText content={message.content} />
        </div>
        <footer className="mt-2 flex items-center justify-between gap-2">
          {contact && tone !== 'refused' ? (
            <a
              href={`tel:${contact.replace(/[^\d+]/g, '')}`}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium ${style.button}`}
            >
              <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
                <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z" />
              </svg>
              <span dir="auto">{text.call(contact)}</span>
            </a>
          ) : (
            <span />
          )}
          <time className="text-[11px] text-gray-500" dateTime={message.createdAt.toISOString()}>
            {timeFormat.format(message.createdAt)}
          </time>
        </footer>
      </article>
    </div>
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

function Tail({ outgoing }: { outgoing: boolean }) {
  return (
    <svg
      viewBox="0 0 8 13"
      className={`absolute top-0 h-[13px] w-2 ${outgoing ? '-end-2 text-bubble-out' : '-start-2 -scale-x-100 text-white'}`}
      aria-hidden="true"
    >
      <path d="M0 0h8L1.6 8.5C.9 9.4 0 9 0 7.8z" fill="currentColor" />
    </svg>
  )
}

const TICK_LABEL: Record<Delivery, string> = {
  sending: 'Sending',
  sent: 'Sent',
  read: 'Answered',
  failed: 'Not sent',
}

function Ticks({ delivery }: { delivery: Delivery }) {
  if (delivery === 'failed') return null
  if (delivery === 'sending') {
    return (
      <svg viewBox="0 0 16 16" className="ms-0.5 size-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" aria-label={TICK_LABEL.sending} role="img">
        <circle cx="8" cy="8" r="5.5" />
        <path d="M8 5v3.2l2 1.3" strokeLinecap="round" />
      </svg>
    )
  }
  const read = delivery === 'read'
  return (
    <svg
      viewBox="0 0 18 12"
      className={`ms-0.5 h-3 w-[18px] ${read ? 'text-tick-read' : 'text-gray-500'}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-label={TICK_LABEL[delivery]}
      role="img"
    >
      <path d="M1.5 6.5l3 3 6-7" />
      {read && <path d="M7.5 9.2l.4.3 6-7" />}
    </svg>
  )
}
