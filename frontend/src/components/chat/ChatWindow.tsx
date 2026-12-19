import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react'
import type { Language } from '../../api/patient'
import type { ChatMessage } from '../../hooks/useChat'
import { MessageBubble } from './MessageBubble'
import { TypingBubble } from './TypingBubble'
import { CHAT_TEXT, hasUrduScript, isLanguage } from './chatText'

interface Props {
  messages: ChatMessage[]
  waiting: boolean
  language: Language
  clinicName: string
  handoffContact: string | null
  onRetry: (key: string) => void
  children?: ReactNode // shown under the welcome note (quick replies)
}

const STICK_DISTANCE_PX = 80

/** The scrolling message list on the patterned background. Stays pinned to the newest message. */
export function ChatWindow({ messages, waiting, language, clinicName, handoffContact, onRetry, children }: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const stick = useRef(true)

  const toBottom = () => {
    const el = scroller.current
    if (el) el.scrollTop = el.scrollHeight
  }

  // A new question from the patient always scrolls down, even if they had scrolled up
  const lastKey = messages.at(-1)?.key
  const lastIsUser = messages.at(-1)?.role === 'user'
  useLayoutEffect(() => {
    if (lastIsUser) stick.current = true
    if (stick.current) toBottom()
  }, [lastKey, lastIsUser, messages, waiting])

  // Keep the newest message in view while the answer streams in or the keyboard opens
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      if (stick.current) toBottom()
    })
    if (content.current) observer.observe(content.current)
    if (scroller.current) observer.observe(scroller.current)
    return () => observer.disconnect()
  }, [])

  const onScroll = () => {
    const el = scroller.current
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_DISTANCE_PX
  }

  const welcome = CHAT_TEXT[language].welcome(clinicName)

  return (
    <div
      ref={scroller}
      onScroll={onScroll}
      className="chat-pattern min-h-0 flex-1 overflow-y-auto overscroll-contain"
      role="log"
      aria-live="polite"
      aria-relevant="additions"
    >
      <div ref={content} className="mx-auto flex max-w-3xl flex-col px-3 pt-3 pb-2 sm:px-6">
        <p
          dir="auto"
          className={`mx-auto max-w-md rounded-lg bg-notice px-3 py-1.5 text-center text-xs text-gray-700 shadow-sm ${
            hasUrduScript(welcome) ? 'font-urdu leading-loose' : 'leading-relaxed'
          }`}
        >
          {welcome}
        </p>
        {children}
        {messages.map((message, i) => {
          const lang = isLanguage(message.language) ? message.language : language
          return (
            <MessageBubble
              key={message.key}
              message={message}
              text={CHAT_TEXT[lang]}
              tail={messages[i - 1]?.role !== message.role}
              handoffContact={handoffContact}
              onRetry={() => onRetry(message.key)}
            />
          )
        })}
        {waiting && <TypingBubble text={CHAT_TEXT[language]} />}
      </div>
    </div>
  )
}
