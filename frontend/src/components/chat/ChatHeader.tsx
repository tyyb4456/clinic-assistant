import type { Language } from '../../api/patient'
import { ThemeToggle } from '../../theme/ThemeToggle'
import { LanguageSwitch } from './LanguageSwitch'
import { type ChatText, hasUrduScript, telHref } from './chatText'

/** The assistant's face: the same mascot as the landing page. */
const ASSISTANT_AVATAR = { src: '/avatar.webp', width: 192, height: 192 }

interface Props {
  name: string
  busy: boolean
  contact: string | null
  text: ChatText
  language: Language
  onLanguage: (language: Language) => void
}

/**
 * Mascot avatar, clinic name, what the assistant is doing, a way to call the clinic, and the
 * language. The language switch is a row of its own below lg, where one line has no room for it.
 */
export function ChatHeader({ name, busy, contact, text, language, onLanguage }: Props) {
  const status = busy ? text.working : text.subtitle
  return (
    <header className="z-10 shrink-0 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-7 md:pt-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3 border-b border-clay-cream-deep pb-3 md:gap-x-4 md:pb-4">
        <img
          {...ASSISTANT_AVATAR}
          alt=""
          className="size-11 shrink-0 rounded-full bg-clay-mint md:size-14"
        />
        <div className="min-w-0 flex-1">
          <h1 dir="auto" className="line-clamp-2 text-lg leading-tight font-extrabold tracking-[-0.01em] text-balance break-words text-clay-ink md:text-[22px]">
            {name}
          </h1>
          <p
            dir="auto"
            aria-live="polite"
            className={`mt-0.5 flex w-fit items-start gap-1.5 text-[13px] text-clay-muted md:text-sm ${
              hasUrduScript(status) ? 'font-urdu leading-loose' : 'leading-snug'
            }`}
          >
            <span
              className={`mt-[0.35em] size-2 shrink-0 rounded-full ${busy ? 'animate-pulse bg-[#e0a458]' : 'bg-clay-mint-strong'}`}
              aria-hidden="true"
            />
            {status}
          </p>
        </div>
        <LanguageSwitch language={language} onLanguage={onLanguage} className="max-lg:order-last max-lg:basis-full" />
        {contact && (
          <a
            href={telHref(contact)}
            aria-label={text.call(contact)}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-clay-surface text-sm font-bold whitespace-nowrap text-clay-ink shadow-clay transition-shadow duration-200 hover:shadow-clay-lg active:shadow-none max-sm:w-11 sm:px-4"
          >
            <PhoneIcon className="size-4 text-clay-deep" />
            <span className={`max-sm:sr-only ${hasUrduScript(text.callShort) ? 'font-urdu' : ''}`}>{text.callShort}</span>
          </a>
        )}
        <ThemeToggle />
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
