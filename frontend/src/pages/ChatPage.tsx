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
          <button type="button" onClick={reload} className="rounded-full bg-chat-header px-5 py-2 text-sm font-medium text-white">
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

  return (
    <div className="flex h-dvh flex-col bg-chat-bg">
      <ChatHeader name={clinic.name} typing={busy} />
      <ChatWindow
        messages={messages}
        waiting={waiting}
        language={language}
        clinicName={clinic.name}
        handoffContact={clinic.handoff_contact}
        onRetry={retry}
      >
        {messages.length === 0 && <QuickReplies language={language} onLanguage={setPicked} onPick={send} disabled={busy} />}
      </ChatWindow>
      <div className="mx-auto w-full max-w-3xl">
        <ChatInput placeholder={CHAT_TEXT[language].placeholder} disabled={busy} onSend={send} />
      </div>
    </div>
  )
}

function ChatSkeleton() {
  return (
    <div className="flex h-dvh flex-col bg-chat-bg" aria-busy="true">
      <div className="flex items-center gap-3 bg-chat-header px-3 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5">
        <div className="size-10 rounded-full bg-white/30" />
        <div className="h-4 w-36 rounded bg-white/30" />
      </div>
      <div className="chat-pattern flex-1" />
    </div>
  )
}

function ChatProblem({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <main className="chat-pattern flex min-h-dvh items-center justify-center bg-chat-bg p-6">
      <div className="max-w-sm rounded-2xl bg-white p-6 text-center shadow-sm">
        <h1 className="text-lg font-semibold text-gray-900">{title}</h1>
        <p className="mt-2 text-sm text-gray-600">{body}</p>
        <div className="mt-4 flex flex-col items-center gap-3">
          {action}
          <Link to="/" className="text-sm text-chat-header underline underline-offset-4">
            Home
          </Link>
        </div>
      </div>
    </main>
  )
}
