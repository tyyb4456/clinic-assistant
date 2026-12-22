import { type ReactNode, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import type { Language } from '../api/patient'
import { ChatDock } from '../components/chat/ChatDock'
import { ChatHeader } from '../components/chat/ChatHeader'
import { ChatInput } from '../components/chat/ChatInput'
import { ChatRail } from '../components/chat/ChatRail'
import { ChatWindow } from '../components/chat/ChatWindow'
import { QuickReplyPills, Welcome } from '../components/chat/QuickReplies'
import { CHAT_TEXT, isLanguage } from '../components/chat/chatText'
import { useChat } from '../hooks/useChat'

/** Patient chat at /c/{clinic-slug}. */
export function ChatPage() {
  const { slug = '' } = useParams()
  return <ClinicChat key={slug} slug={slug} />
}

/**
 * The landing page's clay look: a soft mint/sky wash behind everything. On phones the chat fills
 * the screen; from md it is a floating clay card with the side rail next to it.
 */
const BACKDROP =
  'clay-scope h-dvh bg-clay-canvas bg-[radial-gradient(55%_50%_at_85%_10%,var(--color-clay-glow-mint),transparent_70%),radial-gradient(45%_45%_at_5%_95%,var(--color-clay-glow-sky),transparent_70%)] md:p-6 lg:p-8'
const CARD = 'relative flex min-w-0 flex-1 flex-col overflow-hidden bg-clay-cream md:rounded-[36px] md:shadow-clay-xl'

function ClinicChat({ slug }: { slug: string }) {
  const { clinic, loadState, messages, busy, waiting, send, retry, reload } = useChat(slug)
  const [picked, setPicked] = useState<Language | null>(null)

  useEffect(() => {
    if (clinic) document.title = `${clinic.name} · Chat`
  }, [clinic])

  if (loadState === 'not_found') return <ChatProblem title="Clinic not found" body="Check the chat link your clinic gave you." />
  if (loadState === 'offline') {
    return (
      <ChatProblem
        title="Can't connect"
        body="The clinic's chat can't be reached right now. Check your internet connection."
        action={
          <button
            type="button"
            onClick={reload}
            className="min-h-12 rounded-full bg-[linear-gradient(180deg,#c4ead8_0%,#93d3b8_100%)] px-6 text-sm font-bold text-[#123f33] shadow-clay-mint active:scale-[0.97]"
          >
            Try again
          </button>
        }
      />
    )
  }
  if (loadState === 'loading' || !clinic) return <ChatSkeleton />

  // UI language: the language of the latest message, else the patient's pick, else the clinic's
  const spoken = messages.findLast((m) => isLanguage(m.language))?.language
  const language: Language = isLanguage(spoken)
    ? spoken
    : (picked ?? (isLanguage(clinic.default_language) ? clinic.default_language : 'en'))

  const text = CHAT_TEXT[language]

  return (
    <div className={BACKDROP}>
      <div className="mx-auto flex h-full max-w-5xl gap-5 lg:gap-6">
        <ChatRail contact={clinic.handoff_contact} text={text} />
        <main className={CARD}>
          <ChatHeader name={clinic.name} busy={busy} contact={clinic.handoff_contact} text={text} />
          <ChatWindow
            messages={messages}
            waiting={waiting}
            language={language}
            clinicName={clinic.name}
            handoffContact={clinic.handoff_contact}
            onRetry={retry}
          >
            {messages.length === 0 && <Welcome language={language} clinicName={clinic.name} onLanguage={setPicked} />}
          </ChatWindow>
          <ChatDock>
            <QuickReplyPills language={language} onPick={send} disabled={busy} />
            <ChatInput placeholder={text.placeholder} disclaimer={text.disclaimer} disabled={busy} onSend={send} />
          </ChatDock>
        </main>
      </div>
    </div>
  )
}

function ChatSkeleton() {
  return (
    <div className={BACKDROP} aria-busy="true">
      <div className="mx-auto flex h-full max-w-5xl gap-5 lg:gap-6">
        <div className="hidden w-[88px] shrink-0 rounded-[32px] bg-clay-cream shadow-clay-lg md:block" />
        <div className={CARD}>
          <div className="flex items-center gap-4 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-4 sm:px-7 md:pt-6">
            <div className="size-12 animate-pulse rounded-full bg-clay-mint md:size-16" />
            <div className="flex flex-col gap-2">
              <div className="h-4 w-44 animate-pulse rounded-full bg-clay-cream-deep" />
              <div className="h-3 w-32 animate-pulse rounded-full bg-clay-cream-deep/70" />
            </div>
          </div>
          <div className="flex flex-col gap-4 px-4 pt-6 sm:px-7">
            <div className="h-20 w-full max-w-md animate-pulse rounded-[22px] bg-clay-butter" />
          </div>
        </div>
      </div>
    </div>
  )
}

function ChatProblem({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center bg-clay-canvas p-6">
      <div className="mx-auto w-full max-w-sm rounded-[32px] bg-clay-cream p-8 shadow-clay-xl">
        <h1 className="text-3xl leading-tight font-extrabold tracking-[-0.02em] text-clay-ink">{title}</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-clay-muted">{body}</p>
        <div className="mt-6 flex items-center gap-5">
          {action}
          <Link to="/" className="text-sm font-bold text-clay-deep underline underline-offset-4">
            Home
          </Link>
        </div>
      </div>
    </main>
  )
}
