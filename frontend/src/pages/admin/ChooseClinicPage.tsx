import { OrganizationList, RedirectToSignIn, TaskChooseOrganization, useAuth, useClerk } from '@clerk/react-router'
import { Navigate } from 'react-router'
import { PageSpinner } from '../../components/admin/PageSpinner'

/**
 * `/admin/choose-clinic`: signed in, but no active organization (clinic) yet.
 * If Clerk requires an organization, the session has a "choose-organization" task and
 * Clerk's task component finishes it; otherwise the plain organization list does.
 */
export function ChooseClinicPage() {
  const { isLoaded, isSignedIn, orgId } = useAuth({ treatPendingAsSignedOut: false })
  const clerk = useClerk()

  if (!isLoaded) return <PageSpinner />
  if (!isSignedIn) return <RedirectToSignIn />
  if (orgId) return <Navigate to="/admin/documents" replace />

  const hasTask = clerk.session?.currentTask?.key === 'choose-organization'
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-gray-50 p-4">
      <div className="max-w-sm text-center">
        <h1 className="text-lg font-semibold text-gray-900">Choose your clinic</h1>
        <p className="mt-1 text-sm text-gray-600">
          Each clinic is an organization. Pick the one you work at; ask the clinic owner for an invite if it isn't listed.
        </p>
      </div>
      {hasTask ? (
        <TaskChooseOrganization redirectUrlComplete="/admin/documents" />
      ) : (
        <OrganizationList
          hidePersonal
          afterSelectOrganizationUrl="/admin/documents"
          afterCreateOrganizationUrl="/admin/documents"
        />
      )}
    </main>
  )
}
