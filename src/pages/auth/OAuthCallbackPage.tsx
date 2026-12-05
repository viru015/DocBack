import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowLeft, Loader2 } from 'lucide-react'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { Button } from '@/components/ui/button'
import { useAppState } from '@/hooks/useAppState'
import { OAuthCallbackError } from '@/services/supabaseAuthClient'

interface CallbackFailureState {
  message: string
  isCancelled: boolean
}

export function OAuthCallbackPage() {
  const navigate = useNavigate()
  const { dataMode, isAuthenticated, completeGoogleOAuthApi } = useAppState()
  const isApiMode = dataMode === 'api'
  const initialAuthRef = useRef(isAuthenticated)

  const [failure, setFailure] = useState<CallbackFailureState | null>(null)

  useEffect(() => {
    if (!isApiMode) return

    let active = true
    const currentUrl = window.location.href
    const parsed = new URL(currentUrl)
    const hasOAuthParams =
      parsed.searchParams.has('code') ||
      parsed.searchParams.has('error') ||
      parsed.searchParams.has('error_code') ||
      parsed.hash.includes('error=')

    if (!hasOAuthParams && initialAuthRef.current) {
      navigate('/dashboard', { replace: true })
      return () => {
        active = false
      }
    }

    void completeGoogleOAuthApi(currentUrl)
      .then((targetRoute) => {
        if (!active) return
        navigate(targetRoute, { replace: true })
      })
      .catch((err: unknown) => {
        if (!active) return
        if (err instanceof OAuthCallbackError) {
          setFailure({
            message: err.message,
            isCancelled: err.isCancelled,
          })
          return
        }
        setFailure({
          message:
            err instanceof Error
              ? err.message
              : 'Unable to complete Google sign-in. Please try again.',
          isCancelled: false,
        })
      })

    return () => {
      active = false
    }
  }, [completeGoogleOAuthApi, isApiMode, navigate])

  const effectiveFailure: CallbackFailureState | null = !isApiMode
    ? {
        message: 'Google OAuth sign-in is only available when API mode is enabled.',
        isCancelled: false,
      }
    : failure

  if (effectiveFailure) {
    return (
      <AuthLayout
        title={effectiveFailure.isCancelled ? 'Google sign-in cancelled' : 'Google sign-in failed'}
        subtitle={
          effectiveFailure.isCancelled
            ? 'No changes were made to your account.'
            : 'We could not verify your Google authentication session.'
        }
      >
        <div className="space-y-4">
          <div
            role="alert"
            className={
              effectiveFailure.isCancelled
                ? 'flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/10 p-3 text-xs text-primary'
                : 'flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive'
            }
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{effectiveFailure.message}</span>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            {isAuthenticated ? (
              <Button asChild className="w-full">
                <Link to="/settings">
                  <ArrowLeft className="h-4 w-4" />
                  Back to Settings
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild className="w-full">
                  <Link to="/login">
                    <ArrowLeft className="h-4 w-4" />
                    Back to Sign In
                  </Link>
                </Button>
                <Button asChild variant="outline" className="w-full">
                  <Link to="/register">Create Account</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Signing you in"
      subtitle="Exchanging your Google authorization with Supabase and loading your DocBack workspace."
    >
      <div
        role="status"
        aria-live="polite"
        className="flex flex-col items-center justify-center gap-3 py-6 text-center"
      >
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
        <p className="text-sm font-medium text-foreground">Completing Google authentication...</p>
        <p className="text-xs text-muted-foreground">
          You will be redirected to your dashboard automatically.
        </p>
      </div>
    </AuthLayout>
  )
}
