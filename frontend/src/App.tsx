import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { ChatPage } from './pages/ChatPage'
import { HomePage } from './pages/HomePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { PageSpinner } from './components/admin/PageSpinner'

// Staff only: Clerk and the admin pages load on first visit to /admin, never for patients
const AdminRoot = lazy(() => import('./pages/admin/AdminRoot'))

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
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
