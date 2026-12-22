import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react'
import type { Language } from '../../api/patient'
import type { ChatMessage } from '../../hooks/useChat'
import { MessageBubble } from './MessageBubble'
import { TypingBubble } from './TypingBubble'
import { CHAT_TEXT, isLanguage } from './chatText'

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

/** The scrolling question-and-answer thread. Stays pinned to the newest message. */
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

  return (
    <div
      ref={scroller}
      onScroll={onScroll}
      // A soft mint and sky glow along the bottom, under the frosted dock, so its glass reads as glass
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[radial-gradient(55%_38%_at_100%_100%,var(--color-clay-glow-mint),transparent_70%),radial-gradient(45%_32%_at_0%_100%,var(--color-clay-glow-sky),transparent_70%)]"
      role="log"
      aria-live="polite"
      aria-relevant="additions"
    >
      <div ref={content} className="flex flex-col px-4 pt-4 pb-[calc(var(--chat-dock-h,0px)+1rem)] sm:px-7">
        {children}
        {messages.map((message, i) => {
          const lang = isLanguage(message.language) ? message.language : language
          return (
            <MessageBubble
              key={message.key}
              message={message}
              text={CHAT_TEXT[lang]}
              first={i === 0}
              clinicName={clinicName}
              handoffContact={handoffContact}
              onRetry={() => onRetry(message.key)}
            />
          )
        })}
        {waiting && <TypingBubble text={CHAT_TEXT[language]} clinicName={clinicName} />}
      </div>
    </div>
  )
}
