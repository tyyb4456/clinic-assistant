import { SignIn, SignUp } from '@clerk/react-router'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Scene3D } from '../../components/three/Scene3D'
import { ThemeToggle } from '../../theme/ThemeToggle'
import { SITE } from '../../components/landing/site'

/** The sign-in form on one side; from lg, the assistant and what staff find inside on the other. */
function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="relative grid min-h-dvh bg-clay-canvas lg:grid-cols-2 lg:p-5">
      <div className="absolute top-4 right-4 z-10 lg:top-8 lg:right-8">
        <ThemeToggle />
      </div>
      <div className="hidden flex-col justify-between overflow-hidden rounded-[32px] bg-clay-mint p-10 lg:flex xl:p-14">
        <p className="max-w-md text-[clamp(1.75rem,2.6vw,2.5rem)] leading-[1.12] font-extrabold tracking-[-0.025em] text-balance text-clay-ink">
          Your documents, your patients' questions and how well they were answered.
        </p>
        <Scene3D scene="greet" label="" className="mx-auto h-[min(60dvh,34rem)] w-full" />
      </div>
      <div className="flex flex-col items-center justify-center gap-6 p-4 py-20">
        <Link to="/" className="flex items-center gap-3 rounded-full pr-2">
          <img {...SITE.avatar} alt="" className="size-11 rounded-full bg-clay-mint shadow-clay" />
          <span className="leading-tight">
            <span className="block text-lg font-extrabold tracking-[-0.01em] text-clay-ink">{SITE.brand}</span>
            <span className="block text-xs font-semibold text-clay-muted">Clinic admin</span>
          </span>
        </Link>
        {children}
      </div>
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
