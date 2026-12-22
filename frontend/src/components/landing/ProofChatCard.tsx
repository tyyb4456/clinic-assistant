import { AnimatePresence, m, useInView, useReducedMotion } from 'framer-motion'
import { useCallback, useEffect, useRef, useState } from 'react'
import { HandoffIcon, ReplayIcon } from './icons'
import { SITE } from './site'

const COPY = {
  label: 'Example conversation',
  patient: 'Which medicine should I take for my fever?',
  assistant: "I can't give medical advice. A doctor needs to answer that. Please contact the clinic staff.",
  chip: 'Staff alerted by email',
  replay: 'Replay conversation',
}

/** 0 empty, 1 patient asks, 2 typing, 3 assistant answers, 4 handoff chip. */
type Step = 0 | 1 | 2 | 3 | 4
const FINAL: Step = 4
/** When each step starts, in ms after the sequence begins. Typing shows for 1s, as in the brief. */
const TIMELINE: [Step, number][] = [
  [1, 0],
  [2, 550],
  [3, 1550],
  [4, 2000],
]

const pop = { type: 'spring', duration: 0.45, bounce: 0.25 } as const

/** Decorative demo of the safety handoff: plays once when it scrolls into view, then on Replay. */
export function ProofChatCard({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const seen = useInView(ref, { once: true, amount: 0.6 })
  const reduce = useReducedMotion()
  const [played, setPlayed] = useState<Step>(0)
  const timers = useRef<number[]>([])
  // Reduced motion: always the finished conversation, nothing moves
  const step: Step = reduce ? FINAL : played

  const schedule = useCallback(() => {
    timers.current.forEach(clearTimeout)
    timers.current = TIMELINE.map(([next, at]) => window.setTimeout(() => setPlayed(next), at + 60))
  }, [])

  function replay() {
    if (reduce) return
    setPlayed(0)
    schedule()
  }

  // First play when the card scrolls into view
  useEffect(() => {
    if (seen && !reduce) schedule()
  }, [seen, reduce, schedule])

  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  return (
    <div
      ref={ref}
      role="group"
      aria-label={COPY.label}
      className={`rounded-3xl bg-clay-cream p-4 shadow-clay-xl sm:p-5 ${className}`}
    >
      <div className="flex items-center gap-3">
        <img
          src={SITE.avatar.src}
          alt=""
          width={SITE.avatar.width}
          height={SITE.avatar.height}
          loading="lazy"
          decoding="async"
          className="size-9 rounded-full shadow-clay"
        />
        <p className="flex-1 text-[15px] font-bold text-clay-ink">{SITE.brand}</p>
        <button
          type="button"
          onClick={replay}
          aria-label={COPY.replay}
          title={COPY.replay}
          className="grid size-11 place-items-center rounded-full bg-clay-canvas text-clay-deep shadow-clay transition-shadow duration-200 hover:shadow-clay-lg active:shadow-none"
        >
          <ReplayIcon className="size-[18px]" />
        </button>
      </div>

      {/* Fixed height: bubbles appearing never push the page around */}
      <div className="mt-4 flex h-[208px] flex-col gap-3 text-[15px] leading-snug">
        <AnimatePresence initial={false}>
          {step >= 1 && (
            <m.p
              key="patient"
              initial={reduce ? false : { opacity: 0, scale: 0.94, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              transition={pop}
              style={{ transformOrigin: 'bottom right' }}
              className="max-w-[85%] self-end rounded-2xl rounded-br-md bg-clay-sky px-4 py-2.5 text-clay-ink"
            >
              {COPY.patient}
            </m.p>
          )}

          {step === 2 && (
            <m.div
              key="typing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
              className="flex w-fit gap-1.5 self-start rounded-2xl rounded-bl-md bg-clay-surface px-4 py-3.5 shadow-clay"
              aria-hidden="true"
            >
              {[0, 1, 2].map((dot) => (
                <span key={dot} className="typing-bounce size-2 rounded-full bg-clay-deep" style={{ animationDelay: `${dot * 140}ms` }} />
              ))}
            </m.div>
          )}

          {step >= 3 && (
            <m.p
              key="assistant"
              initial={reduce ? false : { opacity: 0, scale: 0.94, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              transition={pop}
              style={{ transformOrigin: 'bottom left' }}
              className="max-w-[88%] self-start rounded-2xl rounded-bl-md bg-clay-surface px-4 py-2.5 text-clay-ink shadow-clay"
            >
              {COPY.assistant}
            </m.p>
          )}

          {step >= 4 && (
            <m.p
              key="chip"
              initial={reduce ? false : { opacity: 0, y: 10, boxShadow: '0 0 0 0 rgb(150 212 185 / 0)' }}
              animate={{
                opacity: 1,
                y: 0,
                // A soft mint glow that blooms, then settles
                boxShadow: reduce
                  ? '0 0 0 4px rgb(150 212 185 / 0.35)'
                  : ['0 0 0 0 rgb(150 212 185 / 0)', '0 0 0 8px rgb(150 212 185 / 0.45)', '0 0 0 4px rgb(150 212 185 / 0.35)'],
              }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
              className="inline-flex w-fit items-center gap-2 self-start rounded-full bg-clay-mint px-3.5 py-1.5 text-sm font-bold text-clay-deep"
            >
              <HandoffIcon className="size-4" />
              {COPY.chip}
            </m.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
