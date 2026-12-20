import { useEffect, useState } from 'react'
import { type ChatText, hasUrduScript } from './chatText'

const HINT_AFTER_MS = 4_000
const STILL_AFTER_MS = 22_000

/**
 * Where the answer will appear, while it is prepared. A live answer takes about 15 s on the
 * free model, so after a few seconds a line says what is happening, and a later one thanks
 * the patient for waiting.
 */
export function TypingBubble({ text, clinicName }: { text: ChatText; clinicName: string }) {
  const [stage, setStage] = useState<0 | 1 | 2>(0)

  useEffect(() => {
    const hint = setTimeout(() => setStage(1), HINT_AFTER_MS)
    const still = setTimeout(() => setStage(2), STILL_AFTER_MS)
    return () => {
      clearTimeout(hint)
      clearTimeout(still)
    }
  }, [])

  const line = stage === 1 ? text.thinking : stage === 2 ? text.stillThinking : null

  return (
    <div className="mt-4 flex flex-col items-start" role="status" aria-live="polite" aria-label={`${clinicName}: ${text.working}`}>
      <span className="bubble-in flex h-11 origin-bottom-left items-center gap-1.5 rounded-[22px] rounded-es-lg bg-clay-butter px-5 shadow-bubble" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span key={i} className="typing-bounce size-2 rounded-full bg-clay-deep" style={{ animationDelay: `${i * 140}ms` }} />
        ))}
      </span>
      {line && (
        <p dir="auto" key={stage} className={`animate-fade-in mt-1.5 px-2 text-[13px] text-clay-muted ${hasUrduScript(line) ? 'font-urdu leading-loose' : ''}`}>
          {line}
        </p>
      )}
    </div>
  )
}
