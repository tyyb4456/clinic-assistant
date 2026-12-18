import { Link } from 'react-router'

/** Admin landing page. Documents, unanswered questions, evals and analytics come in later phases. */
export function AdminHomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold text-gray-900">Admin</h1>
      <p className="text-gray-600">Documents, unanswered questions and evals will live here.</p>
      <Link to="/" className="text-sm font-medium text-emerald-700 underline underline-offset-4">
        Back to chat
      </Link>
    </main>
  )
}
