import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react'
import type { ChatMessage } from '../../hooks/useChat'
import { MessageBubble } from './MessageBubble'
import type { OpenSource } from './SourceViewer'
import { TypingBubble } from './TypingBubble'
import { CHAT_TEXT, isLanguage } from './chatText'

interface Props {
  messages: ChatMessage[]
  waiting: boolean
  clinicName: string
  handoffContact: string | null
  onRetry: (key: string) => void
  onOpenSource?: (source: OpenSource) => void
  children?: ReactNode // the welcome note
}

const STICK_DISTANCE_PX = 80

/** The scrolling question-and-answer thread. Stays pinned to the newest message. */
export function ChatWindow({ messages, waiting, clinicName, handoffContact, onRetry, onOpenSource, children }: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
  const lastTop = useRef(0)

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
    // border-box: the thread's end padding follows the dock's height, and a padding change alone
    // does not touch the content box. Without it the newest message can stay under the dock.
    if (content.current) observer.observe(content.current, { box: 'border-box' })
    if (scroller.current) observer.observe(scroller.current)
    return () => observer.disconnect()
  }, [])

  const onScroll = () => {
    const el = scroller.current
    if (!el) return
    const nearEnd = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_DISTANCE_PX
    // Only the patient scrolling up lets go of the end. The thread also gets longer by itself (a new
    // line, a taller dock) between our scroll and its event, and that must not count as leaving it.
    if (nearEnd) stick.current = true
    else if (el.scrollTop < lastTop.current) stick.current = false
    lastTop.current = el.scrollTop
  }

  return (
    <div
      ref={scroller}
      onScroll={onScroll}
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      role="log"
      aria-live="polite"
      aria-relevant="additions"
    >
      <div ref={content} className="flex min-h-full flex-col px-4 pt-4 pb-[calc(var(--chat-dock-h,0px)+1rem)] sm:px-7">
        {children}
        {messages.map((message, i) => {
          const lang = isLanguage(message.language) ? message.language : 'en'
          return (
            <MessageBubble
              key={message.key}
              message={message}
              text={CHAT_TEXT[lang]}
              first={i === 0}
              clinicName={clinicName}
              handoffContact={handoffContact}
              onRetry={() => onRetry(message.key)}
              onOpenSource={onOpenSource}
            />
          )
        })}
        {waiting && <TypingBubble text={CHAT_TEXT.en} clinicName={clinicName} />}
      </div>
    </div>
  )
}
