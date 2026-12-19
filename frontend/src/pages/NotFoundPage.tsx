import { Link } from 'react-router'

export function NotFoundPage() {
  return (
    <main className="flex min-h-dvh items-center bg-paper p-6">
      <div className="mx-auto w-full max-w-sm">
        <h1 className="text-3xl leading-tight font-bold tracking-[-0.01em] text-ink-strong">Page not found</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          If you were looking for your clinic's chat, open the link your clinic gave you.
        </p>
        <Link to="/" className="mt-6 inline-block text-sm font-bold text-ink underline underline-offset-4">
          Back to home
        </Link>
      </div>
    </main>
  )
}
