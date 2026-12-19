import { Link } from 'react-router'
import { ApiStatus } from '../components/ApiStatus'

/** `/`: patients arrive through their clinic's link (/c/{slug}), so this only points the way. */
export function HomePage() {
  return (
    <main className="flex min-h-dvh items-center bg-paper p-6">
      <div className="mx-auto w-full max-w-md">
        <div className="grid size-12 place-items-center rounded-xl bg-ink text-lg font-bold text-white" aria-hidden="true">
          +
        </div>
        <h1 className="mt-6 text-[34px] leading-[1.08] font-bold tracking-[-0.02em] text-ink-strong">
          Clinic front desk assistant
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          To chat with your clinic, open the chat link your clinic gave you. You can ask about doctor timings, fees, test
          preparation and appointments.
        </p>
        {import.meta.env.DEV && (
          <Link
            to="/c/demo-clinic"
            className="mt-6 inline-flex min-h-11 items-center rounded-full bg-ink px-5 text-sm font-bold text-white hover:bg-ink-strong"
          >
            Open the demo clinic chat (dev only)
          </Link>
        )}
        <div className="mt-10 flex flex-col gap-3 border-t border-line pt-5">
          <Link to="/admin" className="text-sm font-bold text-ink underline underline-offset-4">
            Clinic staff: admin panel
          </Link>
          <ApiStatus />
        </div>
      </div>
    </main>
  )
}
