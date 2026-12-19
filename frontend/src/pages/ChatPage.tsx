import { type ReactNode, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import type { Language } from '../api/patient'
import { ChatHeader } from '../components/chat/ChatHeader'
import { ChatInput } from '../components/chat/ChatInput'
import { ChatWindow } from '../components/chat/ChatWindow'
import { QuickReplies } from '../components/chat/QuickReplies'
import { CHAT_TEXT, isLanguage } from '../components/chat/chatText'
import { useChat } from '../hooks/useChat'

/** Patient chat at /c/{clinic-slug}. */
export function ChatPage() {
  const { slug = '' } = useParams()
  return <ClinicChat key={slug} slug={slug} />
}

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
          <button type="button" onClick={reload} className="min-h-11 rounded-full bg-ink px-6 text-sm font-bold text-white hover:bg-ink-strong">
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
    <div className="flex h-dvh flex-col bg-paper">
      <ChatHeader name={clinic.name} busy={busy} contact={clinic.handoff_contact} text={text} />
      <ChatWindow
        messages={messages}
        waiting={waiting}
        language={language}
        clinicName={clinic.name}
        handoffContact={clinic.handoff_contact}
        onRetry={retry}
      >
        {messages.length === 0 && (
          <QuickReplies language={language} clinicName={clinic.name} onLanguage={setPicked} onPick={send} disabled={busy} />
        )}
      </ChatWindow>
      <div className="mx-auto w-full max-w-3xl">
        <ChatInput placeholder={text.placeholder} disclaimer={text.disclaimer} disabled={busy} onSend={send} />
      </div>
    </div>
  )
}

function ChatSkeleton() {
  return (
    <div className="flex h-dvh flex-col bg-paper" aria-busy="true">
      <div className="border-b border-line bg-white pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-2.5 sm:px-6">
          <div className="size-10 animate-pulse rounded-xl bg-ink-soft" />
          <div className="flex flex-col gap-1.5">
            <div className="h-4 w-40 animate-pulse rounded bg-ink-soft" />
            <div className="h-3 w-28 animate-pulse rounded bg-ink-soft/70" />
          </div>
        </div>
      </div>
      <div className="mx-auto w-full max-w-3xl flex-1 px-4 pt-8 sm:px-6 sm:pt-14">
        <div className="h-9 w-64 animate-pulse rounded-lg bg-ink-soft" />
        <div className="mt-4 h-4 w-full max-w-md animate-pulse rounded bg-ink-soft/70" />
      </div>
    </div>
  )
}

function ChatProblem({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center bg-paper p-6">
      <div className="mx-auto w-full max-w-sm">
        <h1 className="text-3xl leading-tight font-bold tracking-[-0.01em] text-ink-strong">{title}</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">{body}</p>
        <div className="mt-6 flex items-center gap-5">
          {action}
          <Link to="/" className="text-sm font-bold text-ink underline underline-offset-4">
            Home
          </Link>
        </div>
      </div>
    </main>
  )
}
