import { RedirectToSignIn, useAuth } from '@clerk/react-router'
import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { PageSpinner } from './PageSpinner'

/**
 * Admin pages need a signed-in Clerk user with an active organization (= clinic).
 * This only decides what to render; the API checks the token on every call.
 */
export function RequireStaff({ children }: { children: ReactNode }) {
  // Pending sessions (sign-in done, no organization chosen yet) count as signed in here,
  // so they go to the clinic chooser rather than back to the sign-in form.
  const { isLoaded, isSignedIn, orgId } = useAuth({ treatPendingAsSignedOut: false })

  if (!isLoaded) return <PageSpinner />
  if (!isSignedIn) return <RedirectToSignIn />
  if (!orgId) return <Navigate to="/admin/choose-clinic" replace />
  return children
}
