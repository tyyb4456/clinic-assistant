import { useState } from 'react'
import type { Language } from '../../api/patient'
import { Scene3D } from '../three/Scene3D'
import { CHAT_TEXT } from './chatText'

/** Room for the 3D assistant. Phones never load it: the chat has to open fast on a weak connection. */
const ROOMY = '(min-width: 768px) and (min-height: 760px)'

/** The empty chat: the assistant's greeting as its first bubble and, on larger screens, the assistant itself. */
export function Welcome({ language, clinicName }: { language: Language; clinicName: string }) {
  const text = CHAT_TEXT[language]
  const urdu = language === 'ur'
  const [roomy] = useState(() => window.matchMedia(ROOMY).matches)
  return (
    <section dir={urdu ? 'rtl' : 'ltr'} className="pt-1 pb-2" aria-labelledby="welcome-heading">
      <div className="bubble-in max-w-[92%] origin-bottom-left rounded-[22px] rounded-es-lg bg-clay-butter px-4.5 py-3.5 shadow-bubble sm:max-w-[80%]">
        <h2
          id="welcome-heading"
          className={`font-extrabold text-clay-ink ${urdu ? 'font-urdu text-xl leading-[2]' : 'text-lg leading-snug tracking-[-0.01em]'}`}
        >
          {text.heading}
        </h2>
        <p className={`mt-1 text-base text-clay-ink/85 ${urdu ? 'font-urdu leading-[2.1]' : 'leading-relaxed'}`}>{text.intro(clinicName)}</p>
      </div>
      {roomy && <Scene3D scene="greet" label="" className="mx-auto mt-6 h-[clamp(14rem,calc(100dvh-33rem),26rem)] max-w-md" />}
    </section>
  )
}

/** Common questions above the message box, all in one quiet style. One tap sends the full question. */
export function QuickReplyPills({ language, onPick, disabled }: { language: Language; onPick: (message: string) => void; disabled: boolean }) {
  const text = CHAT_TEXT[language]
  const urdu = language === 'ur'
  return (
    <div className="shrink-0 px-3 pt-2 sm:px-7">
      {/* One row that scrolls sideways on narrow screens, so it never eats into the thread */}
      <ul
        dir={urdu ? 'rtl' : 'ltr'}
        aria-label="Common questions"
        className="-mx-3 flex gap-2 overflow-x-auto px-3 pt-1 pb-2 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
      >
        {text.quickReplies.map((reply) => (
          <li key={reply.label} className="shrink-0">
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(reply.message)}
              title={reply.message}
              className={`min-h-11 rounded-full bg-clay-surface px-4 text-sm font-bold whitespace-nowrap text-clay-ink ring-1 ring-clay-cream-deep transition-[transform,background-color,opacity] duration-150 ease-out hover:bg-clay-mint active:scale-[0.97] disabled:opacity-50 ${
                urdu ? 'font-urdu leading-loose' : ''
              }`}
            >
              {reply.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
