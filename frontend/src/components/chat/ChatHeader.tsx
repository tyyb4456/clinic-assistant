import { type ChatText, hasUrduScript, telHref } from './chatText'

function initials(name: string): string {
  const words = name.split(/\s+/).filter((w) => /\p{L}/u.test(w))
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2)).toUpperCase()
}

interface Props {
  name: string
  busy: boolean
  contact: string | null
  text: ChatText
}

/** Clinic name and monogram, what the assistant is doing, and a way to call the clinic. */
export function ChatHeader({ name, busy, contact, text }: Props) {
  const status = busy ? text.working : text.subtitle
  return (
    <header className="z-10 shrink-0 border-b border-line bg-white pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-2.5 sm:px-6">
        <div
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink text-[15px] font-bold tracking-wide text-white"
          aria-hidden="true"
        >
          {initials(name)}
        </div>
        <div className="min-w-0 flex-1">
          <h1 dir="auto" className="truncate text-[17px] leading-tight font-bold text-ink-strong">
            {name}
          </h1>
          <p
            dir="auto"
            aria-live="polite"
            className={`flex items-center gap-1.5 truncate text-[13px] text-muted ${
              hasUrduScript(status) ? 'font-urdu leading-loose' : 'leading-tight'
            }`}
          >
            <span
              className={`size-1.5 shrink-0 rounded-full ${busy ? 'animate-pulse bg-ink' : 'bg-emerald-600'}`}
              aria-hidden="true"
            />
            {status}
          </p>
        </div>
        {contact && (
          <a
            href={telHref(contact)}
            aria-label={text.call(contact)}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-line px-3.5 text-sm font-bold text-ink transition-colors hover:bg-ink-soft"
          >
            <PhoneIcon />
            <span className={`max-sm:sr-only ${hasUrduScript(text.callShort) ? 'font-urdu' : ''}`}>{text.callShort}</span>
          </a>
        )}
      </div>
    </header>
  )
}

export function PhoneIcon({ className = 'size-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z" />
    </svg>
  )
}
