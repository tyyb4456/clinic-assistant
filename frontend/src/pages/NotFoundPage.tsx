import { Link } from 'react-router'

export function NotFoundPage() {
  return (
    <main className="clay-scope flex min-h-dvh items-center bg-clay-canvas p-6">
      <div className="mx-auto w-full max-w-md">
        <img src="/avatar.webp" alt="" width={192} height={192} className="size-20 rounded-full bg-clay-mint" />
        <h1 className="mt-6 text-4xl leading-tight font-extrabold tracking-[-0.025em] text-clay-ink">Page not found</h1>
        <p className="mt-3 text-[17px] leading-relaxed text-clay-muted">
          If you were looking for your clinic's chat, open the link your clinic gave you.
        </p>
        <Link
          to="/"
          className="mt-7 inline-flex min-h-12 items-center rounded-full bg-clay-ink px-6 text-[15px] font-bold text-clay-canvas transition-opacity duration-150 hover:opacity-90"
        >
          Go to the home page
        </Link>
      </div>
    </main>
  )
}
