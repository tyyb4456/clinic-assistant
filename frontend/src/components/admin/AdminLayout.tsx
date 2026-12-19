import { OrganizationSwitcher, UserButton } from '@clerk/react-router'
import { useState, type ComponentType, type SVGProps } from 'react'
import { Link, NavLink, Outlet } from 'react-router'
import { ApiError } from '../../api/client'
import { useMe, useUnanswered } from '../../hooks/useAdmin'
import { ChartIcon, ChatIcon, CloseIcon, DocumentIcon, ExternalIcon, MenuIcon, PeopleIcon, QuestionIcon, SettingsIcon } from './icons'
import { Spinner } from './PageSpinner'
import { ErrorNotice } from './ui'

interface NavItem {
  to: string
  label: string
  icon: ComponentType<SVGProps<SVGSVGElement>>
}

const NAV: NavItem[] = [
  { to: '/admin/documents', label: 'Documents', icon: DocumentIcon },
  { to: '/admin/unanswered', label: 'Unanswered', icon: QuestionIcon },
  { to: '/admin/evals', label: 'Quality', icon: ChartIcon },
  { to: '/admin/settings', label: 'Clinic settings', icon: SettingsIcon },
  { to: '/admin/members', label: 'Staff', icon: PeopleIcon },
]

const clerkSwitcherAppearance = {
  elements: {
    rootBox: 'w-full',
    organizationSwitcherTrigger: 'w-full justify-between rounded-lg border border-gray-200 px-2.5 py-2 hover:bg-gray-50',
  },
}

/** Sidebar (desktop) or top bar with a menu (phone), and the current admin page. */
export function AdminLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const me = useMe()
  const openQuestions = useUnanswered('open').data?.length ?? 0

  const closeMenu = () => setMenuOpen(false)

  return (
    <div className="min-h-dvh bg-gray-50 md:flex">
      {/* Phone: top bar */}
      <div className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-gray-200 bg-white px-4 md:hidden">
        <Brand />
        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-controls="admin-nav"
          className="-mr-2 rounded-lg p-2 text-gray-700 hover:bg-gray-100"
        >
          {menuOpen ? <CloseIcon /> : <MenuIcon />}
          <span className="sr-only">{menuOpen ? 'Close menu' : 'Open menu'}</span>
        </button>
      </div>

      <aside
        id="admin-nav"
        className={`${menuOpen ? 'flex' : 'hidden'} fixed inset-x-0 top-14 bottom-0 z-10 flex-col overflow-y-auto border-gray-200 bg-white md:sticky md:top-0 md:flex md:h-dvh md:w-64 md:shrink-0 md:border-r`}
      >
        <div className="hidden h-16 items-center px-5 md:flex">
          <Brand />
        </div>
        <div className="px-3 pt-3 md:pt-0">
          <OrganizationSwitcher
            hidePersonal
            afterSelectOrganizationUrl="/admin/documents"
            afterCreateOrganizationUrl="/admin/documents"
            appearance={clerkSwitcherAppearance}
          />
        </div>
        <nav aria-label="Admin" className="mt-4 flex flex-col gap-0.5 px-3">
          {NAV.map((item) => (
            <NavItemLink
              key={item.to}
              item={item}
              badge={item.to === '/admin/unanswered' ? openQuestions : 0}
              onNavigate={closeMenu}
            />
          ))}
        </nav>
        <div className="mt-auto border-t border-gray-100 p-3">
          {me.data && (
            <a
              href={`/c/${me.data.clinic.slug}`}
              target="_blank"
              rel="noreferrer"
              className="mb-2 flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 hover:text-gray-900"
            >
              <ChatIcon className="size-5 text-gray-400" />
              <span className="flex-1">Patient chat</span>
              <ExternalIcon className="size-4 text-gray-400" />
            </a>
          )}
          <div className="flex items-center gap-3 px-3 py-1.5">
            <UserButton />
            {me.data && (
              <span className="text-xs font-medium text-gray-500">{me.data.role === 'owner' ? 'Owner' : 'Staff'}</span>
            )}
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto max-w-5xl">
          <ClinicGate me={me} />
        </div>
      </main>
    </div>
  )
}

/** The pages only make sense once the API knows this organization's clinic. */
function ClinicGate({ me }: { me: ReturnType<typeof useMe> }) {
  if (me.isPending) {
    return (
      <div className="flex items-center gap-3 py-16 text-sm text-gray-500" role="status">
        <Spinner /> Loading your clinic…
      </div>
    )
  }
  if (me.error) {
    const notLinked = me.error instanceof ApiError && me.error.status === 403
    return notLinked ? (
      <div className="max-w-lg rounded-xl border border-gray-200 bg-white p-6">
        <h1 className="text-lg font-semibold text-gray-900">This organization isn't set up as a clinic</h1>
        <p className="mt-2 text-sm text-gray-600">
          {me.error.message}. Switch to your clinic with the switcher in the menu, or ask whoever set up the assistant to
          link this organization.
        </p>
      </div>
    ) : (
      <ErrorNotice onRetry={() => me.refetch()}>Couldn't reach the server: {me.error.message}</ErrorNotice>
    )
  }
  return <Outlet />
}

function NavItemLink({ item, badge, onNavigate }: { item: NavItem; badge: number; onNavigate: () => void }) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
          isActive ? 'bg-emerald-50 text-chat-header' : 'text-gray-700 hover:bg-gray-50 hover:text-gray-900'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <Icon className={`size-5 ${isActive ? 'text-chat-header' : 'text-gray-400'}`} />
          <span className="flex-1">{item.label}</span>
          {badge > 0 && (
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-700 tabular-nums">
              {badge}
            </span>
          )}
        </>
      )}
    </NavLink>
  )
}

function Brand() {
  return (
    <Link to="/admin/documents" className="flex items-center gap-2.5">
      <span className="flex size-8 items-center justify-center rounded-lg bg-chat-header text-white">
        <ChatIcon className="size-4.5" />
      </span>
      <span className="text-sm leading-tight">
        <span className="block font-semibold text-gray-900">Front Desk</span>
        <span className="block text-xs text-gray-500">Clinic admin</span>
      </span>
    </Link>
  )
}
