import { type KeyboardEvent, lazy, Suspense } from 'react'
import type { Language } from '../../api/patient'
import { CHAT_TEXT, LANGUAGES, hasUrduScript } from './chatText'

// The glass lens (WebGL) loads after the chat, so it adds nothing to the patient's first load.
// Until it arrives the mint pill simply jumps between languages.
const GlassLens = lazy(() => import('@/components/liquid-glass/glass-lens'))

/** The language of the chat's own words, always in reach. Answers follow the language the patient writes in. */
export function LanguageSwitch({ language, onLanguage, className = '' }: { language: Language; onLanguage: (language: Language) => void; className?: string }) {
  // One tab stop; the arrow keys move the choice, as in any radio group
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = (LANGUAGES.indexOf(language) + step + LANGUAGES.length) % LANGUAGES.length
    onLanguage(LANGUAGES[next])
    event.currentTarget.querySelectorAll<HTMLElement>('[role=radio]')[next]?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label="Language"
      onKeyDown={onKeyDown}
      className={`relative isolate inline-flex gap-1 rounded-full bg-clay-surface p-1 shadow-clay-inset ring-1 ring-clay-cream-deep ${className}`}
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
            tabIndex={selected ? 0 : -1}
            onClick={() => onLanguage(lang)}
            className={`relative min-h-11 flex-1 rounded-full px-4 text-sm font-bold whitespace-nowrap md:min-h-10 ${
              selected ? 'text-clay-deep [[data-glass-traveling]_&]:text-clay-muted' : 'text-clay-muted hover:text-clay-ink'
            } ${hasUrduScript(CHAT_TEXT[lang].label) ? 'font-urdu' : ''}`}
          >
            {selected && (
              <span
                aria-hidden="true"
                data-glass-highlight=""
                className="absolute inset-0 rounded-full bg-clay-mint [[data-glass-moving]_&]:opacity-0"
              />
            )}
            <span className="relative z-20">{CHAT_TEXT[lang].label}</span>
          </button>
        )
      })}
    </div>
  )
}
