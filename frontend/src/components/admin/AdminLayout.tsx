import { OrganizationSwitcher, UserButton } from '@clerk/react-router'
import { useState, type ComponentType, type SVGProps } from 'react'
import { Link, NavLink, Outlet } from 'react-router'
import { ApiError } from '../../api/client'
import { ThemeToggle } from '../../theme/ThemeToggle'
import { SITE } from '../landing/site'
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
    organizationSwitcherTrigger:
      'w-full justify-between rounded-2xl bg-clay-surface px-3 py-2.5 shadow-clay ring-1 ring-clay-cream-deep hover:shadow-clay-lg',
  },
}

/**
 * Clay admin shell: a floating sidebar panel (md and up) or a top bar with a menu (phone), and the
 * current page on the clay canvas. Same look and light/dark theme as the landing page and chat.
 */
export function AdminLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const me = useMe()
  const openQuestions = useUnanswered('open').data?.length ?? 0

  const closeMenu = () => setMenuOpen(false)

  return (
    <div className="min-h-dvh bg-clay-canvas bg-[radial-gradient(50%_40%_at_100%_0%,var(--color-clay-glow-mint),transparent_70%)] md:flex md:gap-6 md:p-5 lg:p-6">
      {/* Phone: top bar */}
      <div className="sticky top-0 z-20 px-3 pt-3 md:hidden">
        <div className="flex h-16 items-center justify-between gap-2 rounded-full bg-clay-cream/90 pr-2.5 pl-3 shadow-clay-lg backdrop-blur-md">
          <Brand />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-controls="admin-nav"
              className="grid size-11 place-items-center rounded-full bg-clay-cream text-clay-ink shadow-clay active:shadow-none"
            >
              {menuOpen ? <CloseIcon /> : <MenuIcon />}
              <span className="sr-only">{menuOpen ? 'Close menu' : 'Open menu'}</span>
            </button>
          </div>
        </div>
      </div>

      <aside
        id="admin-nav"
        className={`${menuOpen ? 'flex' : 'hidden'} fixed inset-x-3 top-[5.25rem] bottom-3 z-10 flex-col overflow-y-auto rounded-[28px] bg-clay-cream shadow-clay-xl md:sticky md:inset-auto md:top-5 md:flex md:h-[calc(100dvh-2.5rem)] md:w-64 md:shrink-0 md:rounded-[32px] md:shadow-clay-lg lg:top-6 lg:h-[calc(100dvh-3rem)]`}
      >
        <div className="hidden px-5 pt-6 pb-5 md:block">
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
        <nav aria-label="Admin" className="mt-5 flex flex-col gap-1 px-3">
          {NAV.map((item) => (
            <NavItemLink
              key={item.to}
              item={item}
              badge={item.to === '/admin/unanswered' ? openQuestions : 0}
              onNavigate={closeMenu}
            />
          ))}
        </nav>
        <div className="mt-auto p-3">
          {me.data && (
            <a
              href={`/c/${me.data.clinic.slug}`}
              target="_blank"
              rel="noreferrer"
              className="mb-2 flex min-h-11 items-center gap-3 rounded-2xl px-3 text-sm font-semibold text-clay-muted transition-[background-color,color,box-shadow] duration-150 hover:bg-clay-surface hover:text-clay-ink hover:shadow-clay"
            >
              <ChatIcon className="size-5" />
              <span className="flex-1">Patient chat</span>
              <ExternalIcon className="size-4" />
            </a>
          )}
          <div className="flex items-center gap-3 border-t border-clay-cream-deep px-2 pt-3">
            <UserButton />
            {me.data && (
              <span className="flex-1 text-xs font-semibold text-clay-muted">{me.data.role === 'owner' ? 'Owner' : 'Staff'}</span>
            )}
            {/* Phones have the switch in the top bar */}
            <ThemeToggle className="ml-auto max-md:hidden" />
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 md:px-2 md:py-4 lg:py-6">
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
      <div className="flex items-center gap-3 py-16 text-sm text-clay-muted" role="status">
        <Spinner /> Loading your clinic…
      </div>
    )
  }
  if (me.error) {
    const notLinked = me.error instanceof ApiError && me.error.status === 403
    return notLinked ? (
      <div className="max-w-lg rounded-[24px] bg-clay-cream p-6 shadow-clay">
        <h1 className="text-lg font-extrabold text-clay-ink">This organization isn't set up as a clinic</h1>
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
        `flex min-h-11 items-center gap-3 rounded-2xl px-3 text-sm font-semibold transition-[background-color,color,box-shadow] duration-150 ${
          isActive ? 'bg-clay-mint text-clay-deep shadow-clay' : 'text-clay-ink hover:bg-clay-surface hover:shadow-clay'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <Icon className={`size-5 ${isActive ? 'text-clay-deep' : 'text-clay-muted'}`} />
          <span className="flex-1">{item.label}</span>
          {badge > 0 && (
            <span className="rounded-full bg-clay-peach px-2 py-0.5 text-xs font-bold text-clay-on-peach tabular-nums">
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
    <Link to="/admin/documents" className="flex min-h-11 items-center gap-3 rounded-full pr-2">
      <img {...SITE.avatar} alt="" className="size-10 rounded-full bg-clay-mint shadow-clay" />
      <span className="leading-tight">
        <span className="block text-[15px] font-extrabold tracking-[-0.01em] text-clay-ink">{SITE.brand}</span>
        <span className="block text-xs font-semibold text-clay-muted">Clinic admin</span>
      </span>
    </Link>
  )
}
