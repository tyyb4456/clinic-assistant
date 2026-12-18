import { Link } from 'react-router'
import { ApiStatus } from '../components/ApiStatus'

/** Patient-facing chat. The WhatsApp-style UI is built in Phase 4. */
export function ChatPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold text-gray-900">Clinic Front Desk Assistant</h1>
      <p className="text-gray-600">The patient chat will live here.</p>
      <ApiStatus />
      <Link to="/admin" className="text-sm font-medium text-emerald-700 underline underline-offset-4">
        Go to admin
      </Link>
    </main>
  )
}
