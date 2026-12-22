import { lazy, Suspense } from 'react'
import type { Language } from '../../api/patient'
import { CHAT_TEXT, LANGUAGES, hasUrduScript } from './chatText'

// The glass lens (WebGL) loads after the chat, so it adds nothing to the patient's first load.
// Until it arrives the mint pill simply jumps between languages, as it always did.
const GlassLens = lazy(() => import('@/components/liquid-glass/glass-lens'))

/** The empty chat: the language choice, then the assistant's greeting as its first bubble. */
export function Welcome({
  language,
  clinicName,
  onLanguage,
}: {
  language: Language
  clinicName: string
  onLanguage: (language: Language) => void
}) {
  const text = CHAT_TEXT[language]
  const urdu = language === 'ur'
  return (
    <section dir={urdu ? 'rtl' : 'ltr'} className="pt-3 pb-2" aria-labelledby="welcome-heading">
      {/* The clay track stays; the choice travels between languages as a glass lens */}
      <div
        role="radiogroup"
        aria-label="Language"
        className="relative isolate inline-flex gap-1 rounded-full bg-clay-surface p-1 shadow-clay-inset ring-1 ring-clay-cream-deep"
      >
        <Suspense fallback={null}>
          <GlassLens value={language} />
        </Suspense>
        {LANGUAGES.map((lang) => {
          const selected = lang === language
          return (
            <button
              key={lang}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onLanguage(lang)}
              className={`relative min-h-9 rounded-full px-4 text-[13px] font-bold ${
                selected ? 'text-clay-deep [[data-glass-traveling]_&]:text-clay-muted' : 'text-clay-muted hover:text-clay-ink'
              } ${hasUrduScript(CHAT_TEXT[lang].label) ? 'font-urdu' : ''}`}
            >
              {selected && (
                <span
                  aria-hidden="true"
                  data-glass-highlight=""
                  className="absolute inset-0 rounded-full bg-clay-mint shadow-clay [[data-glass-moving]_&]:opacity-0"
                />
              )}
              <span className="relative z-20">{CHAT_TEXT[lang].label}</span>
            </button>
          )
        })}
      </div>

      <div className="bubble-in mt-5 max-w-[92%] origin-bottom-left rounded-[22px] rounded-es-lg bg-clay-butter px-4.5 py-3.5 shadow-bubble sm:max-w-[80%]">
        <h2
          id="welcome-heading"
          className={`font-extrabold text-clay-ink ${urdu ? 'font-urdu text-xl leading-[2]' : 'text-lg leading-snug tracking-[-0.01em]'}`}
        >
          {text.heading}
        </h2>
        <p className={`mt-1 text-[15px] text-clay-ink/85 ${urdu ? 'font-urdu leading-[2.1]' : 'leading-relaxed'}`}>
          {text.intro(clinicName)}
        </p>
      </div>
    </section>
  )
}

/** Peach, mint, sky, butter: the same tints as the landing page, one per topic. */
const PILL_TINTS = [
  'bg-clay-peach text-clay-on-peach',
  'bg-clay-mint text-clay-deep',
  'bg-clay-bubble-sky text-clay-on-sky',
  'bg-clay-butter text-clay-on-butter',
]

/** Common questions as clay pills above the message box. One tap sends the full question. */
export function QuickReplyPills({ language, onPick, disabled }: { language: Language; onPick: (message: string) => void; disabled: boolean }) {
  const text = CHAT_TEXT[language]
  const urdu = language === 'ur'
  return (
    <div className="shrink-0 px-3 pt-2 sm:px-7">
      {/* One row that scrolls sideways on narrow screens, so it never eats into the thread */}
      <ul
        dir={urdu ? 'rtl' : 'ltr'}
        aria-label="Common questions"
        className="-mx-1 flex gap-2 overflow-x-auto px-1 pt-1 pb-2 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible"
      >
        {text.quickReplies.map((reply, i) => (
          <li key={reply.label} className="shrink-0">
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(reply.message)}
              title={reply.message}
              className={`min-h-10 rounded-full px-4 text-sm font-bold whitespace-nowrap shadow-bubble transition-[transform,box-shadow,opacity] duration-150 ease-out active:scale-[0.97] disabled:opacity-50 ${
                PILL_TINTS[i % PILL_TINTS.length]
              } ${urdu ? 'font-urdu leading-loose' : ''}`}
            >
              {reply.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
