import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { ChatPage } from './pages/ChatPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { PageSpinner } from './components/admin/PageSpinner'

// Staff only: Clerk and the admin pages load on first visit to /admin, never for patients
const AdminRoot = lazy(() => import('./pages/admin/AdminRoot'))
// Marketing page: framer-motion and the landing sections load only at /, never with the patient chat
const LandingPage = lazy(() => import('./pages/LandingPage'))

/** The landing page's "Try the live demo" goes to /chat: this is the clinic it opens. */
const DEMO_CLINIC_SLUG = 'demo-clinic'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={
            // Same colour as the page, so the moment before the chunk arrives is not a flash
            <Suspense fallback={<div className="min-h-dvh bg-clay-canvas" />}>
              <LandingPage />
            </Suspense>
          }
        />
        <Route path="/chat" element={<Navigate to={`/c/${DEMO_CLINIC_SLUG}`} replace />} />
        <Route path="/c/:slug" element={<ChatPage />} />
        <Route
          path="/admin/*"
          element={
            <Suspense fallback={<PageSpinner />}>
              <AdminRoot />
            </Suspense>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  )
}
