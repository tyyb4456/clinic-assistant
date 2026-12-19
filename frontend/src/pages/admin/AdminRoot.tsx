import { ClerkProvider } from '@clerk/react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { ApiError } from '../../api/client'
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

/** Clerk theme: neutral surfaces, the chat's green as the accent. */
const clerkAppearance = {
  variables: {
    colorPrimary: '#0b6e5b',
    borderRadius: '0.5rem',
    fontFamily: 'inherit',
  },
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

  if (!PUBLISHABLE_KEY) {
    return (
      <main className="mx-auto max-w-md p-6 text-sm text-gray-700">
        Staff sign-in is not configured: set <code>VITE_CLERK_PUBLISHABLE_KEY</code> in{' '}
        <code>frontend/.env</code> and restart the dev server.
      </main>
    )
  }

  return (
    <ClerkProvider
      publishableKey={PUBLISHABLE_KEY}
      appearance={clerkAppearance}
      signInUrl="/admin/sign-in"
      signUpUrl="/admin/sign-up"
      signInFallbackRedirectUrl="/admin"
      signUpFallbackRedirectUrl="/admin"
      afterSignOutUrl="/admin/sign-in"
      taskUrls={{ 'choose-organization': '/admin/choose-clinic' }}
    >
      <QueryClientProvider client={queryClient}>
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
      </QueryClientProvider>
    </ClerkProvider>
  )
}
