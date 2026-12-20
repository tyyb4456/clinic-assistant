import { SignIn, SignUp } from '@clerk/react-router'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ThemeToggle } from '../../theme/ThemeToggle'
import { SITE } from '../../components/landing/site'

function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center gap-6 bg-clay-canvas bg-[radial-gradient(55%_45%_at_85%_10%,var(--color-clay-glow-mint),transparent_70%),radial-gradient(45%_40%_at_5%_95%,var(--color-clay-glow-sky),transparent_70%)] p-4">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <Link to="/" className="flex items-center gap-3 rounded-full pr-2">
        <img {...SITE.avatar} alt="" className="size-11 rounded-full bg-clay-mint shadow-clay" />
        <span className="leading-tight">
          <span className="block text-lg font-extrabold tracking-[-0.01em] text-clay-ink">{SITE.brand}</span>
          <span className="block text-xs font-semibold text-clay-muted">Clinic admin</span>
        </span>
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
