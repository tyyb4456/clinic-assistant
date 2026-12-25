import type { VoiceError, VoiceState } from '../../hooks/useVoiceNote'
import { MAX_SECONDS } from '../../hooks/useVoiceNote'
import { type ChatText, hasUrduScript } from './chatText'

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

interface StatusProps {
  state: VoiceState
  seconds: number
  error: VoiceError | null
  text: ChatText['voice']
  onCancel: () => void
}

/** The line above the message box: the timer and Cancel while a voice note is made, or what went wrong. */
export function VoiceStatus({ state, seconds, error, text, onCancel }: StatusProps) {
  const urdu = hasUrduScript(text.recording)
  const active = state === 'recording' || state === 'transcribing'
  const type = urdu ? 'font-urdu leading-loose' : 'leading-snug'
  return (
    // The live region is always there, so screen readers announce what appears in it
    <div role="status" dir={urdu ? 'rtl' : 'ltr'}>
      {active && (
        <div className="mb-2 flex items-center gap-3 rounded-[20px] bg-clay-bubble px-4 py-1.5 text-clay-ink">
          <span
            aria-hidden="true"
            className={`size-2.5 shrink-0 animate-pulse rounded-full motion-reduce:animate-none ${state === 'recording' ? 'bg-clay-emergency-text' : 'bg-clay-mint-strong'}`}
          />
          <div className="min-w-0 flex-1 py-1">
            <p className={`text-sm font-bold ${type}`}>
              {state === 'recording' ? text.recording : text.transcribing}
              {state === 'recording' && (
                <span aria-hidden="true" dir="ltr" className="mx-2 inline-block font-sans tabular-nums">
                  {clock(seconds)} / {clock(MAX_SECONDS)}
                </span>
              )}
            </p>
            <p className={`text-xs text-clay-muted ${type}`}>{text.notice}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className={`min-h-11 shrink-0 rounded-full px-3 text-sm font-bold text-clay-deep underline underline-offset-4 ${urdu ? 'font-urdu' : ''}`}
          >
            {text.cancel}
          </button>
        </div>
      )}
      {!active && error && <p className={`mb-2 px-2 text-sm font-bold text-clay-emergency-text ${type}`}>{text.errors[error]}</p>}
    </div>
  )
}

interface ButtonProps {
  state: VoiceState
  text: ChatText['voice']
  onStart: () => void
  onStop: () => void
}

/** Tap to record, tap again to stop. */
export function MicButton({ state, text, onStart, onStop }: ButtonProps) {
  const recording = state === 'recording'
  return (
    <button
      type="button"
      onClick={recording ? onStop : onStart}
      disabled={state === 'starting' || state === 'transcribing'}
      aria-label={recording ? text.stop : text.start}
      title={recording ? text.stop : text.start}
      className={`grid size-13 shrink-0 place-items-center rounded-full ring-1 transition-[transform,background-color,opacity] duration-150 ease-out active:scale-95 disabled:opacity-50 ${
        recording
          ? 'bg-clay-emergency-bg text-clay-emergency-text ring-clay-emergency-text'
          : 'bg-clay-surface text-clay-deep ring-clay-cream-deep hover:bg-clay-mint'
      }`}
    >
      <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {recording ? (
          <rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" />
        ) : (
          <path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
        )}
      </svg>
    </button>
  )
}
