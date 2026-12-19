import { useEffect, useState } from 'react'
import { type ChatText, hasUrduScript } from './chatText'

const HINT_AFTER_MS = 4_000
const STILL_AFTER_MS = 22_000

/**
 * Three bouncing dots while the answer is being prepared. A live answer takes about 15 s
 * on the free model, so after a few seconds a line says what is happening, and a later
 * one thanks the patient for waiting.
 */
export function TypingBubble({ text }: { text: ChatText }) {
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
    <div className="mt-2 flex flex-col items-start" role="status" aria-live="polite">
      <div className="relative rounded-lg rounded-ss-none bg-white px-3.5 py-3 shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
        <svg viewBox="0 0 8 13" className="absolute -start-2 top-0 h-[13px] w-2 -scale-x-100 text-white" aria-hidden="true">
          <path d="M0 0h8L1.6 8.5C.9 9.4 0 9 0 7.8z" fill="currentColor" />
        </svg>
        <span className="flex items-center gap-1" aria-label="typing">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="typing-dot size-2 rounded-full bg-gray-400"
              style={{ animationDelay: `${i * 160}ms` }}
            />
          ))}
        </span>
      </div>
      {line && (
        <p
          dir="auto"
          key={stage}
          className={`animate-fade-in mt-1 ms-1 text-xs text-gray-600 ${hasUrduScript(line) ? 'font-urdu leading-loose' : ''}`}
        >
          {line}
        </p>
      )}
    </div>
  )
}
