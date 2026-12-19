import { type FormEvent, type KeyboardEvent, useLayoutEffect, useRef, useState } from 'react'
import { hasUrduScript } from './chatText'

const MAX_LENGTH = 1000
const MAX_HEIGHT_PX = 128

interface Props {
  placeholder: string
  disclaimer: string
  disabled: boolean // an answer is on its way: typing is fine, sending waits
  onSend: (text: string) => boolean
}

/** A message box that grows with the text, the send button inside it, and the advice note under it. */
export function ChatInput({ placeholder, disclaimer, disabled, onSend }: Props) {
  const [value, setValue] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)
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
    <form onSubmit={submit} className="shrink-0 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
      <div className="relative flex items-end gap-2 rounded-[22px] bg-white p-1.5 ps-4 ring-1 ring-line shadow-[0_6px_24px_-12px_rgba(22,34,79,0.25)] transition-shadow focus-within:ring-2 focus-within:ring-ink">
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
          className={`block min-h-10 w-full flex-1 resize-none self-center bg-transparent py-2 text-base text-ink-strong outline-none placeholder:text-muted/80 focus-visible:outline-none ${
            urdu ? 'font-urdu leading-[2]' : 'leading-6'
          }`}
        />
        {length > MAX_LENGTH - 100 && (
          <span
            className={`absolute -top-6 end-3 text-xs ${length > MAX_LENGTH ? 'font-bold text-stamp' : 'text-muted'}`}
          >
            {length}/{MAX_LENGTH}
          </span>
        )}
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-white transition-[background-color,transform] duration-150 hover:bg-ink-strong active:scale-95 disabled:bg-line disabled:text-muted"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
          </svg>
        </button>
      </div>
      <p dir="auto" className={`mt-2 px-2 text-center text-xs text-muted ${hasUrduScript(disclaimer) ? 'font-urdu leading-loose' : ''}`}>
        {disclaimer}
      </p>
    </form>
  )
}
