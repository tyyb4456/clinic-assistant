import { type ReactNode, useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ChatDock } from '../components/chat/ChatDock'
import { ChatHeader } from '../components/chat/ChatHeader'
import { ChatInput } from '../components/chat/ChatInput'
import { ChatWindow } from '../components/chat/ChatWindow'
import { type OpenSource, SourceViewer } from '../components/chat/SourceViewer'
import { Welcome } from '../components/chat/Welcome'
import { CHAT_TEXT } from '../components/chat/chatText'
import { LostLayout } from '../components/LostLayout'
import { useChat } from '../hooks/useChat'

/** Patient chat at /c/{clinic-slug}. */
export function ChatPage() {
  const { slug = '' } = useParams()
  return <ClinicChat key={slug} slug={slug} />
}

/** On phones the chat fills the screen; from md it is one clay card on the page. */
const BACKDROP = 'clay-scope h-dvh bg-clay-canvas md:p-6'
const CARD = 'relative mx-auto flex h-full max-w-4xl min-w-0 flex-col overflow-hidden bg-clay-cream md:rounded-3xl md:shadow-clay-lg'

function ClinicChat({ slug }: { slug: string }) {
  const { clinic, loadState, messages, busy, waiting, send, retry, reload, transcribe, loadSource, loadSourceFile } =
    useChat(slug)
  const [source, setSource] = useState<OpenSource | null>(null)
  const closeSource = useCallback(() => setSource(null), [])

  useEffect(() => {
    if (clinic) document.title = `${clinic.name} · Chat`
  }, [clinic])

  if (loadState === 'not_found') return <LostLayout title="Clinic not found" body="Check the chat link your clinic gave you." />
  if (loadState === 'offline') {
    return (
      <ChatProblem
        title="Can't connect"
        body="The clinic's chat can't be reached right now. Check your internet connection."
        action={
          <button
            type="button"
            onClick={reload}
            className="min-h-12 rounded-full bg-clay-action px-6 text-sm font-bold text-clay-on-action shadow-clay-mint active:scale-[0.97]"
          >
            Try again
          </button>
        }
      />
    )
  }
  if (loadState === 'loading' || !clinic) return <ChatSkeleton />

  const text = CHAT_TEXT.en

  return (
    <div className={BACKDROP}>
        <main className={CARD}>
          <ChatHeader
            name={clinic.name}
            busy={busy}
            contact={clinic.handoff_contact}
            text={text}
          />
          <ChatWindow
            messages={messages}
            waiting={waiting}
            clinicName={clinic.name}
            handoffContact={clinic.handoff_contact}
            onRetry={retry}
            onOpenSource={setSource}
          >
            {messages.length === 0 && <Welcome onPick={send} disabled={busy} />}
          </ChatWindow>
          <ChatDock>
            <ChatInput
              placeholder={text.placeholder}
              disclaimer={text.disclaimer}
              disabled={busy}
              onSend={send}
              voiceText={text.voice}
              onTranscribe={transcribe}
            />
          </ChatDock>
        </main>
        <SourceViewer source={source} load={loadSource} loadFile={loadSourceFile} onClose={closeSource} />
    </div>
  )
}

function ChatSkeleton() {
  return (
    <div className={BACKDROP} aria-busy="true">
        <div className={CARD}>
          <div className="flex items-center gap-4 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-4 sm:px-7 md:pt-6">
            <div className="size-11 animate-pulse rounded-full bg-clay-mint md:size-14" />
            <div className="flex flex-col gap-2">
              <div className="h-4 w-44 animate-pulse rounded-full bg-clay-cream-deep" />
              <div className="h-3 w-32 animate-pulse rounded-full bg-clay-cream-deep/70" />
            </div>
          </div>
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4">
            <div className="h-10 w-64 animate-pulse rounded-full bg-clay-cream-deep" />
            <div className="h-4 w-52 animate-pulse rounded-full bg-clay-cream-deep/70" />
          </div>
        </div>
    </div>
  )
}

/** Offline: plain text and a button, nothing that itself needs the network. */
function ChatProblem({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <main className="clay-scope flex min-h-dvh items-center bg-clay-canvas p-6">
      <div className="mx-auto w-full max-w-md">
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
