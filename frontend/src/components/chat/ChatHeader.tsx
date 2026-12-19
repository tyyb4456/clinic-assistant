function initials(name: string): string {
  const words = name.split(/\s+/).filter((w) => /\p{L}/u.test(w))
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2)).toUpperCase()
}

/** Clinic name, a letter avatar (no logo), and "online" / "typing…" like a chat app. */
export function ChatHeader({ name, typing }: { name: string; typing: boolean }) {
  return (
    <header className="z-10 flex shrink-0 items-center gap-3 bg-chat-header px-3 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 text-white shadow-sm">
      <div
        className="grid size-10 shrink-0 place-items-center rounded-full bg-white/90 text-sm font-semibold text-chat-header"
        aria-hidden="true"
      >
        {initials(name)}
      </div>
      <div className="min-w-0">
        <h1 dir="auto" className="truncate text-base leading-tight font-semibold">
          {name}
        </h1>
        <p className="text-[13px] leading-tight text-white/80" aria-live="polite">
          {typing ? <span className="italic">typing…</span> : 'online'}
        </p>
      </div>
    </header>
  )
}
