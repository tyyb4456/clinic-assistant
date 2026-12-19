import type { ReactNode } from 'react'
import type { Language } from '../../api/patient'
import { CHAT_TEXT, LANGUAGES, hasUrduScript } from './chatText'

interface Props {
  language: Language
  clinicName: string
  onLanguage: (language: Language) => void
  onPick: (message: string) => void
  disabled: boolean
}

/** Same order as each language's quickReplies: timings, fees, test preparation, booking. */
const TOPIC_ICONS: ReactNode[] = [
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </>,
  <>
    <rect x="3.5" y="6.5" width="17" height="11" rx="2" />
    <circle cx="12" cy="12" r="2.5" />
    <path d="M6.5 9.5v5M17.5 9.5v5" />
  </>,
  <>
    <path d="M9 3.5h6M10 3.5v6.2L5.3 17.8A1.8 1.8 0 0 0 6.9 20.5h10.2a1.8 1.8 0 0 0 1.6-2.7L14 9.7V3.5" />
    <path d="M7.6 14.5h8.8" />
  </>,
  <>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
    <path d="M3.5 10h17M8 3v4M16 3v4M9.5 15l2 2 3.5-3.5" />
  </>,
]

/** The empty chat: a greeting, the language choice and four common questions. */
export function QuickReplies({ language, clinicName, onLanguage, onPick, disabled }: Props) {
  const text = CHAT_TEXT[language]
  const urdu = language === 'ur'
  return (
    <section dir={urdu ? 'rtl' : 'ltr'} className="animate-fade-in pt-6 pb-4 sm:pt-12" aria-labelledby="welcome-heading">
      <div role="radiogroup" aria-label="Language" className="inline-flex gap-1 rounded-full bg-white p-1 ring-1 ring-line">
        {LANGUAGES.map((lang) => (
          <button
            key={lang}
            type="button"
            role="radio"
            aria-checked={lang === language}
            onClick={() => onLanguage(lang)}
            className={`min-h-8 rounded-full px-3.5 text-[13px] font-bold transition-colors ${
              lang === language ? 'bg-ink text-white' : 'text-muted hover:text-ink-strong'
            } ${hasUrduScript(CHAT_TEXT[lang].label) ? 'font-urdu' : ''}`}
          >
            {CHAT_TEXT[lang].label}
          </button>
        ))}
      </div>

      <h2
        id="welcome-heading"
        className={`mt-6 font-bold text-ink-strong ${
          urdu ? 'font-urdu text-[28px] leading-[1.9] sm:text-4xl' : 'text-[34px] leading-[1.08] tracking-[-0.02em] sm:text-5xl'
        }`}
      >
        {text.heading}
      </h2>
      <p className={`mt-3 max-w-[52ch] text-[15px] text-muted ${urdu ? 'font-urdu leading-[2.1]' : 'leading-relaxed'}`}>
        {text.intro(clinicName)}
      </p>

      <ul className="mt-6 grid gap-2 sm:grid-cols-2">
        {text.quickReplies.map((reply, i) => (
          <li key={reply.label}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(reply.message)}
              className="group flex min-h-16 w-full items-center gap-3 rounded-2xl bg-white p-3 text-start ring-1 ring-line transition-[box-shadow,background-color] hover:ring-ink/40 active:bg-ink-soft disabled:opacity-50"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink-soft text-ink" aria-hidden="true">
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  {TOPIC_ICONS[i]}
                </svg>
              </span>
              <span className="min-w-0">
                <span className={`block text-[15px] font-bold text-ink-strong ${urdu ? 'font-urdu leading-loose' : 'leading-snug'}`}>
                  {reply.label}
                </span>
                <span className={`block truncate text-[13px] text-muted ${urdu ? 'font-urdu leading-loose' : 'leading-snug'}`}>
                  {reply.message}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
