import { SignIn, SignUp } from '@clerk/react-router'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-gray-50 p-4">
      <Link to="/" className="flex items-center gap-2.5">
        <span className="flex size-9 items-center justify-center rounded-lg bg-chat-header text-white">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="size-5" aria-hidden>
            <path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4A8 8 0 1 1 20 12z" />
          </svg>
        </span>
        <span className="font-semibold text-gray-900">Front Desk · Clinic admin</span>
      </Link>
      {children}
    </main>
  )
}

/** `/admin/sign-in/*`: Clerk's sign-in, path routing under this route. */
export function SignInPage() {
  return (
    <AuthShell>
      <SignIn />
    </AuthShell>
  )
}

/** `/admin/sign-up/*`: where an invited staff member creates their account. */
export function SignUpPage() {
  return (
    <AuthShell>
      <SignUp />
    </AuthShell>
  )
}
