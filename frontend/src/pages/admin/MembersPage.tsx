import { OrganizationProfile } from '@clerk/react-router'
import { PageHeader } from '../../components/admin/ui'
import { useMe } from '../../hooks/useAdmin'

const profileAppearance = {
  elements: {
    rootBox: 'w-full',
    cardBox: 'w-full max-w-none shadow-none border border-gray-200 rounded-[24px]',
  },
}

/**
 * `/admin/members/*`: staff invites, roles and removal happen in Clerk (the organization's
 * members). Clerk lets only admins (our owners) invite or remove; the webhook keeps our
 * users mirror in step.
 */
export function MembersPage() {
  const me = useMe()
  return (
    <>
      <PageHeader
        title="Staff"
        description={
          me.data?.role === 'owner'
            ? 'Invite staff by email, change roles or remove access. Admins are clinic owners; members are staff.'
            : 'Who can sign in to this clinic. Only the clinic owner can invite or remove people.'
        }
      />
      <OrganizationProfile appearance={profileAppearance} />
    </>
  )
}
