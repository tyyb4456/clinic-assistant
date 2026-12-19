import type { Language } from '../../api/patient'
import { CHAT_TEXT, LANGUAGES, hasUrduScript } from './chatText'

interface Props {
  language: Language
  onLanguage: (language: Language) => void
  onPick: (message: string) => void
  disabled: boolean
}

/** First-load suggestions, in English, Urdu or Roman Urdu. */
export function QuickReplies({ language, onLanguage, onPick, disabled }: Props) {
  const text = CHAT_TEXT[language]
  return (
    <section className="mt-3 flex flex-col items-center gap-2.5" aria-label="Suggested questions">
      <div role="radiogroup" aria-label="Language" className="flex rounded-full bg-white/80 p-0.5 text-xs shadow-sm">
        {LANGUAGES.map((lang) => (
          <button
            key={lang}
            type="button"
            role="radio"
            aria-checked={lang === language}
            onClick={() => onLanguage(lang)}
            className={`min-h-8 rounded-full px-3 font-medium transition-colors ${
              lang === language ? 'bg-chat-header text-white' : 'text-gray-600 hover:text-gray-900'
            } ${hasUrduScript(CHAT_TEXT[lang].label) ? 'font-urdu' : ''}`}
          >
            {CHAT_TEXT[lang].label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-2" dir={language === 'ur' ? 'rtl' : 'ltr'}>
        {text.quickReplies.map((reply) => (
          <button
            key={reply.label}
            type="button"
            disabled={disabled}
            onClick={() => onPick(reply.message)}
            className={`min-h-9 rounded-full border border-chat-header/30 bg-white px-3.5 text-sm font-medium text-chat-header shadow-sm transition-colors hover:bg-emerald-50 active:bg-emerald-100 disabled:opacity-50 ${
              language === 'ur' ? 'font-urdu leading-loose' : ''
            }`}
          >
            {reply.label}
          </button>
        ))}
      </div>
    </section>
  )
}
