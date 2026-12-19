import { Link } from 'react-router'
import { ApiStatus } from '../components/ApiStatus'

/** `/`: patients arrive through their clinic's link (/c/{slug}), so this only points the way. */
export function HomePage() {
  return (
    <main className="chat-pattern flex min-h-dvh items-center justify-center bg-chat-bg p-6">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-gray-900">Clinic Front Desk Assistant</h1>
        <p className="mt-2 text-sm leading-relaxed text-gray-600">
          To chat with your clinic, open the chat link your clinic gave you.
        </p>
        {import.meta.env.DEV && (
          <Link
            to="/c/demo-clinic"
            className="mt-4 inline-flex min-h-10 items-center rounded-full bg-chat-header px-4 text-sm font-medium text-white"
          >
            Open the demo clinic chat (dev only)
          </Link>
        )}
        <div className="mt-6 flex flex-col gap-3 border-t border-gray-100 pt-4">
          <Link to="/admin" className="text-sm font-medium text-chat-header underline underline-offset-4">
            Clinic staff: admin panel
          </Link>
          <ApiStatus />
        </div>
      </div>
    </main>
  )
}
