import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ErrorBoundary } from '@/components/common/ErrorBoundary'
import { LoadingState } from '@/components/common/LoadingState'
import { AppLayout } from '@/components/layout/AppLayout'
import { Toaster } from '@/components/ui/toaster'
import { AppStateProvider } from '@/context/AppStateContext'
import { ThemeProvider } from '@/context/ThemeContext'

const LandingPage = lazy(() =>
  import('@/pages/LandingPage').then((m) => ({ default: m.LandingPage })),
)
const LoginPage = lazy(() =>
  import('@/pages/auth/LoginPage').then((m) => ({ default: m.LoginPage })),
)
const RegisterPage = lazy(() =>
  import('@/pages/auth/RegisterPage').then((m) => ({ default: m.RegisterPage })),
)
const ForgotPasswordPage = lazy(() =>
  import('@/pages/auth/ForgotPasswordPage').then((m) => ({
    default: m.ForgotPasswordPage,
  })),
)
const OAuthCallbackPage = lazy(() =>
  import('@/pages/auth/OAuthCallbackPage').then((m) => ({
    default: m.OAuthCallbackPage,
  })),
)
const DashboardPage = lazy(() =>
  import('@/pages/app/DashboardPage').then((m) => ({ default: m.DashboardPage })),
)
const MyDocumentsPage = lazy(() =>
  import('@/pages/app/MyDocumentsPage').then((m) => ({ default: m.MyDocumentsPage })),
)
const DocumentPreviewPage = lazy(() =>
  import('@/pages/app/DocumentPreviewPage').then((m) => ({
    default: m.DocumentPreviewPage,
  })),
)
const MyFoldersPage = lazy(() =>
  import('@/pages/app/MyFoldersPage').then((m) => ({ default: m.MyFoldersPage })),
)
const CategoriesPage = lazy(() =>
  import('@/pages/app/CategoriesPage').then((m) => ({ default: m.CategoriesPage })),
)
const UploadDocumentPage = lazy(() =>
  import('@/pages/app/UploadDocumentPage').then((m) => ({
    default: m.UploadDocumentPage,
  })),
)
const RemindersPage = lazy(() =>
  import('@/pages/app/RemindersPage').then((m) => ({ default: m.RemindersPage })),
)
const BackupRecoveryPage = lazy(() =>
  import('@/pages/app/BackupRecoveryPage').then((m) => ({
    default: m.BackupRecoveryPage,
  })),
)
const ProfilePage = lazy(() =>
  import('@/pages/app/ProfilePage').then((m) => ({ default: m.ProfilePage })),
)
const SettingsPage = lazy(() =>
  import('@/pages/app/SettingsPage').then((m) => ({ default: m.SettingsPage })),
)

export function App() {
  return (
    <ThemeProvider>
      <AppStateProvider>
        <BrowserRouter>
          <ErrorBoundary homeHref="/">
            <Suspense
              fallback={
                <div className="p-6 max-w-4xl mx-auto">
                  <LoadingState variant="spinner" label="Loading DocBack..." />
                </div>
              }
            >
              <Routes>
                {/* Public & Auth routes */}
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/auth/callback" element={<OAuthCallbackPage />} />

                {/* Authenticated Application Layout routes */}
                <Route element={<AppLayout />}>
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/documents" element={<MyDocumentsPage />} />
                  <Route path="/documents/:id" element={<DocumentPreviewPage />} />
                  <Route path="/folders" element={<MyFoldersPage />} />
                  <Route path="/categories" element={<CategoriesPage />} />
                  <Route path="/upload" element={<UploadDocumentPage />} />
                  <Route path="/reminders" element={<RemindersPage />} />
                  <Route path="/backup" element={<BackupRecoveryPage />} />
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                </Route>

                {/* Catch-all fallback */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
          <Toaster />
        </BrowserRouter>
      </AppStateProvider>
    </ThemeProvider>
  )
}

export default App
