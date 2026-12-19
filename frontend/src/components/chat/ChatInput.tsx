import { type FormEvent, type KeyboardEvent, useLayoutEffect, useRef, useState } from 'react'
import { hasUrduScript } from './chatText'

const MAX_LENGTH = 1000
const MAX_HEIGHT_PX = 128

interface Props {
  placeholder: string
  disabled: boolean // an answer is on its way: typing is fine, sending waits
  onSend: (text: string) => boolean
}

/** Rounded input that grows with the text, and a round send button. */
export function ChatInput({ placeholder, disabled, onSend }: Props) {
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
    <form
      onSubmit={submit}
      className="flex shrink-0 items-end gap-2 bg-chat-bg px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      <div className="relative flex min-h-11 flex-1 items-center rounded-3xl bg-white px-4 shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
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
          className={`block w-full resize-none bg-transparent py-2.5 text-base text-gray-900 outline-none placeholder:text-gray-500 ${
            urdu ? 'font-urdu leading-[2]' : 'leading-6'
          }`}
        />
        {length > MAX_LENGTH - 100 && (
          <span
            className={`absolute -top-5 end-3 text-[11px] ${length > MAX_LENGTH ? 'font-semibold text-red-700' : 'text-gray-500'}`}
          >
            {length}/{MAX_LENGTH}
          </span>
        )}
      </div>
      <button
        type="submit"
        disabled={!canSend}
        aria-label="Send"
        className="grid size-11 shrink-0 place-items-center rounded-full bg-chat-send text-white shadow transition-[background-color,transform] duration-150 active:scale-95 disabled:bg-gray-400"
      >
        <svg viewBox="0 0 24 24" className="size-5 translate-x-px rtl:-scale-x-100" fill="currentColor" aria-hidden="true">
          <path d="M3.4 20.4 21 12 3.4 3.6l-.1 6.5L15 12 3.3 13.9z" />
        </svg>
      </button>
    </form>
  )
}
