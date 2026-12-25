import { ClerkProvider } from '@clerk/react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { ApiError } from '../../api/client'
import { useTheme, type Theme } from '../../theme/theme'
import { AdminLayout } from '../../components/admin/AdminLayout'
import { RequireStaff } from '../../components/admin/RequireStaff'
import { ChooseClinicPage } from './ChooseClinicPage'
import { DocumentsPage } from './DocumentsPage'
import { EvalDashboardPage } from './EvalDashboardPage'
import { MembersPage } from './MembersPage'
import { SettingsPage } from './SettingsPage'
import { SignInPage, SignUpPage } from './SignInPage'
import { UnansweredPage } from './UnansweredPage'

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined

/**
 * Clerk draws its own widgets (sign-in, user menu, clinic switcher), often in portals outside the
 * admin wrapper, so they get the clay colours as values, one set per theme. Mirrors index.css.
 */
const CLERK_COLORS: Record<Theme, Record<string, string>> = {
  light: {
    colorPrimary: '#0a6b4d',
    colorPrimaryForeground: '#ffffff',
    colorBackground: '#fcfbf9',
    colorForeground: '#1b1b18',
    colorMutedForeground: '#5d5a53',
    colorMuted: '#ebe9e2',
    colorNeutral: '#1b1b18',
    colorInput: '#ffffff',
    colorInputForeground: '#1b1b18',
    colorBorder: '#e0ddd4',
    colorRing: '#0a6b4d',
    colorDanger: '#b42318',
    colorModalBackdrop: 'rgb(18 18 16 / 0.55)',
  },
  dark: {
    colorPrimary: '#34d399',
    colorPrimaryForeground: '#04231a',
    colorBackground: '#1f1f1c',
    colorForeground: '#eceae4',
    colorMutedForeground: '#a6a199',
    colorMuted: '#2d2d28',
    colorNeutral: '#eceae4',
    colorInput: '#2a2a26',
    colorInputForeground: '#eceae4',
    colorBorder: '#37372f',
    colorRing: '#4ade9f',
    colorDanger: '#ff9e7d',
    colorShadow: '#000000',
    colorModalBackdrop: 'rgb(0 0 0 / 0.55)',
  },
}

function clerkAppearance(theme: Theme) {
  return {
    variables: { ...CLERK_COLORS[theme], borderRadius: '0.75rem', fontFamily: 'inherit' },
    elements: {
      cardBox: 'shadow-clay-lg rounded-[24px]',
      formButtonPrimary: 'min-h-11',
      formFieldInput: 'min-h-11',
      socialButtonsBlockButton: 'min-h-11 bg-clay-surface ring-1 ring-clay-cream-deep hover:ring-clay-deep',
    },
  }
}

function newQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 10_000,
        // A 4xx (signed out, forbidden, not found) won't fix itself by retrying
        retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
      },
    },
  })
}

/**
 * Everything under /admin. Loaded lazily (App.tsx), so the patient chat never downloads
 * Clerk. ClerkProvider sits inside the app's BrowserRouter, so Clerk navigates with it.
 */
export default function AdminRoot() {
  const [queryClient] = useState(newQueryClient)
  const { theme } = useTheme()

  if (!PUBLISHABLE_KEY) {
    return (
      <main className="clay-scope clay-admin min-h-dvh bg-clay-canvas p-6 text-sm text-clay-ink">
        <p className="mx-auto max-w-md">
          Staff sign-in is not configured: set <code>VITE_CLERK_PUBLISHABLE_KEY</code> in <code>frontend/.env</code> and
          restart the dev server.
        </p>
      </main>
    )
  }

  return (
    <ClerkProvider
      publishableKey={PUBLISHABLE_KEY}
      appearance={clerkAppearance(theme)}
      signInUrl="/admin/sign-in"
      signUpUrl="/admin/sign-up"
      signInFallbackRedirectUrl="/admin"
      signUpFallbackRedirectUrl="/admin"
      afterSignOutUrl="/admin/sign-in"
      taskUrls={{ 'choose-organization': '/admin/choose-clinic' }}
    >
      <QueryClientProvider client={queryClient}>
        {/* clay-scope: clay focus ring and color-scheme; clay-admin: the admin palette (index.css) */}
        <div className="clay-scope clay-admin min-h-dvh bg-clay-canvas text-clay-ink">
        <Routes>
          <Route path="sign-in/*" element={<SignInPage />} />
          <Route path="sign-up/*" element={<SignUpPage />} />
          <Route path="choose-clinic/*" element={<ChooseClinicPage />} />
          <Route
            element={
              <RequireStaff>
                <AdminLayout />
              </RequireStaff>
            }
          >
            <Route index element={<Navigate to="/admin/documents" replace />} />
            <Route path="documents" element={<DocumentsPage />} />
            <Route path="unanswered" element={<UnansweredPage />} />
            <Route path="evals" element={<EvalDashboardPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="members/*" element={<MembersPage />} />
            <Route path="*" element={<Navigate to="/admin/documents" replace />} />
          </Route>
        </Routes>
        </div>
      </QueryClientProvider>
    </ClerkProvider>
  )
}
