import { useState } from 'react'
import { Scene3D } from '../three/Scene3D'
import { CHAT_TEXT } from './chatText'

/** Room for the 3D assistant. Phones never load it: the chat has to open fast on a weak connection. */
const ROOMY = '(min-width: 768px) and (min-height: 760px)'

/** The empty chat, centred: a greeting and four common questions. Gone once the first message is sent. */
export function Welcome({ onPick, disabled }: { onPick: (message: string) => void; disabled: boolean }) {
  const text = CHAT_TEXT.en
  const [roomy] = useState(() => window.matchMedia(ROOMY).matches)
  return (
    <section className="m-auto flex w-full max-w-xl flex-col items-center py-4 text-center" aria-labelledby="welcome-heading">
      {roomy && <Scene3D scene="greet" label="" className="mb-6 h-[clamp(12rem,calc(100dvh-36rem),20rem)] w-full max-w-sm" />}
      <h2 id="welcome-heading" className="text-[clamp(2rem,5vw,3rem)] leading-[1.05] font-extrabold tracking-[-0.03em] text-balance text-clay-ink">
        {text.heading}
      </h2>
      <p className="mt-3 text-base text-clay-muted sm:text-lg">{text.intro}</p>
      <ul aria-label="Common questions" className="mt-7 grid w-full max-w-md grid-cols-2 gap-2.5">
        {text.quickReplies.map((reply) => (
          <li key={reply.label}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(reply.message)}
              title={reply.message}
              className="min-h-12 w-full rounded-full bg-clay-surface px-3 text-sm font-bold text-clay-ink ring-1 ring-clay-cream-deep transition-[transform,background-color,opacity] duration-150 ease-out hover:bg-clay-mint active:scale-[0.97] disabled:opacity-50"
            >
              {reply.label}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
