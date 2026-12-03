import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { Toaster } from '@/components/ui/toaster'
import { AppStateProvider } from '@/context/AppStateContext'
import { ThemeProvider } from '@/context/ThemeContext'
import { LandingPage } from '@/pages/LandingPage'
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage'
import { LoginPage } from '@/pages/auth/LoginPage'
import { RegisterPage } from '@/pages/auth/RegisterPage'
import { BackupRecoveryPage } from '@/pages/app/BackupRecoveryPage'
import { CategoriesPage } from '@/pages/app/CategoriesPage'
import { DashboardPage } from '@/pages/app/DashboardPage'
import { DocumentPreviewPage } from '@/pages/app/DocumentPreviewPage'
import { MyDocumentsPage } from '@/pages/app/MyDocumentsPage'
import { MyFoldersPage } from '@/pages/app/MyFoldersPage'
import { ProfilePage } from '@/pages/app/ProfilePage'
import { RemindersPage } from '@/pages/app/RemindersPage'
import { SettingsPage } from '@/pages/app/SettingsPage'
import { UploadDocumentPage } from '@/pages/app/UploadDocumentPage'

export function App() {
  return (
    <ThemeProvider>
      <AppStateProvider>
        <BrowserRouter>
          <Routes>
            {/* Public & Auth routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />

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
          <Toaster />
        </BrowserRouter>
      </AppStateProvider>
    </ThemeProvider>
  )
}

export default App
