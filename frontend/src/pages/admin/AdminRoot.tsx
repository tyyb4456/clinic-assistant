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
    colorPrimary: '#1f6b55',
    colorPrimaryForeground: '#ffffff',
    colorBackground: '#fffaf1',
    colorForeground: '#17332f',
    colorMutedForeground: '#4a5f5b',
    colorMuted: '#f1e9db',
    colorNeutral: '#17332f',
    colorInput: '#ffffff',
    colorInputForeground: '#17332f',
    colorBorder: '#e7dccb',
    colorRing: '#1f6b55',
    colorDanger: '#b42318',
    colorModalBackdrop: 'rgb(23 51 47 / 0.45)',
  },
  dark: {
    colorPrimary: '#5fbf9a',
    colorPrimaryForeground: '#0f221f',
    colorBackground: '#172d28',
    colorForeground: '#e6f0ec',
    colorMutedForeground: '#a3b8b2',
    colorMuted: '#223d37',
    colorNeutral: '#e6f0ec',
    colorInput: '#1f3832',
    colorInputForeground: '#e6f0ec',
    colorBorder: '#2c4842',
    colorRing: '#7dd3af',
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
