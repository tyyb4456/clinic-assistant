import { type FormEvent, type KeyboardEvent, useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useVoiceNote } from '../../hooks/useVoiceNote'
import { type ChatText, hasUrduScript } from './chatText'
import { MicButton, VoiceStatus } from './VoiceNote'

const MAX_LENGTH = 1000
const MAX_HEIGHT_PX = 128

interface Props {
  placeholder: string
  disclaimer: string
  disabled: boolean // an answer is on its way: typing is fine, sending waits
  onSend: (text: string) => boolean
  voiceText: ChatText['voice']
  onTranscribe: (audio: Blob, signal: AbortSignal) => Promise<string>
}

/** A round clay message box that grows with the text, the mic and a mint send button beside it, and the advice note under it. */
export function ChatInput({ placeholder, disclaimer, disabled, onSend, voiceText, onTranscribe }: Props) {
  const [value, setValue] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)
  // A voice note only fills the box, after anything already typed. The patient checks it and sends.
  const addText = useCallback((text: string) => {
    setValue((typed) => (typed.trim() ? `${typed.trimEnd()} ${text}` : text))
    // On a phone, focus would open the keyboard over the text they need to read
    if (!window.matchMedia('(pointer: coarse)').matches) ref.current?.focus()
  }, [])
  const voice = useVoiceNote(onTranscribe, addText)
  const canSend = !disabled && value.trim().length > 0 && value.trim().length <= MAX_LENGTH

  const submit = (event?: FormEvent) => {
    event?.preventDefault()
    if (canSend && onSend(value)) setValue('')
    ref.current?.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends on a keyboard; on a phone the return key adds a line and the button sends
    const coarse = window.matchMedia('(pointer: coarse)').matches
    if (event.key === 'Enter' && !event.shiftKey && !coarse && !event.nativeEvent.isComposing) {
      event.preventDefault()
      submit()
    }
  }

  const urdu = hasUrduScript(value || placeholder)
  const length = value.trim().length

  // Grow with the text; Urdu's taller line height changes it too
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT_PX)}px`
  }, [value, urdu])

  return (
    <form onSubmit={submit} className="shrink-0 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-7 md:pb-5">
      <VoiceStatus state={voice.state} seconds={voice.seconds} error={voice.error} text={voiceText} onCancel={voice.cancel} />
      <div className="relative flex items-end gap-2.5 sm:gap-3">
      <div className="flex min-h-13 min-w-0 flex-1 items-center rounded-[26px] bg-clay-surface px-5 shadow-clay-inset ring-1 ring-clay-cream-deep transition-shadow duration-150 focus-within:ring-2 focus-within:ring-clay-deep">
        <label htmlFor="chat-input" className="sr-only">
          Message
        </label>
        <textarea
          id="chat-input"
          ref={ref}
          rows={1}
          dir={!value && urdu ? 'rtl' : 'auto'} // an empty box follows its Urdu placeholder
          value={value}
          maxLength={MAX_LENGTH + 200}
          placeholder={placeholder}
          enterKeyHint="send"
          autoComplete="off"
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
          className={`block min-h-10 w-full flex-1 resize-none self-center bg-transparent py-2.5 text-base text-clay-ink outline-none placeholder:text-clay-muted/80 focus-visible:outline-none ${
            urdu ? 'font-urdu leading-[2]' : 'leading-6'
          }`}
        />
      </div>
        {length > MAX_LENGTH - 100 && (
          <span
            className={`absolute -top-6 end-16 text-xs ${length > MAX_LENGTH ? 'font-bold text-clay-emergency-text' : 'text-clay-muted'}`}
          >
            {length}/{MAX_LENGTH}
          </span>
        )}
        {voice.supported && <MicButton state={voice.state} text={voiceText} onStart={voice.start} onStop={voice.stop} />}
        {/* Paper plane in a mint clay button; dips on press. Grey and flat until there is something to send */}
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send"
          className="grid size-13 shrink-0 place-items-center rounded-full bg-[linear-gradient(180deg,#c4ead8_0%,#93d3b8_100%)] text-[#123f33] shadow-clay-mint transition-[transform,box-shadow] duration-150 ease-out active:scale-95 disabled:bg-none disabled:bg-clay-cream-deep disabled:text-clay-muted/70 disabled:shadow-none"
        >
          <svg viewBox="0 0 24 24" className="size-6 rtl:-scale-x-100" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 3 10 14M21 3l-7 18-4-7-7-4z" />
          </svg>
        </button>
      </div>
      <p dir="auto" className={`mt-2.5 px-2 text-center text-xs text-clay-muted ${hasUrduScript(disclaimer) ? 'font-urdu leading-loose' : ''}`}>
        {disclaimer}
      </p>
    </form>
  )
}
