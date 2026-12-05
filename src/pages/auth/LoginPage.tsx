import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AlertCircle, CheckCircle2, Eye, EyeOff, Lock, LogIn, Mail } from 'lucide-react'
import { GoogleOAuthButton } from '@/components/auth/GoogleOAuthButton'
import { AuthLayout, Divider } from '@/components/layout/AuthLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/hooks/useAppState'

const loginSchema = z.object({
  email: z.string().email('Please enter a valid student or personal email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
})

type LoginFormValues = z.infer<typeof loginSchema>

export function LoginPage() {
  const navigate = useNavigate()
  const { dataMode, loginDemo, loginApi, loginWithGoogleApi } = useAppState()
  const isApiMode = dataMode === 'api'

  const [showPassword, setShowPassword] = useState(false)
  const [isGoogleLoading, setIsGoogleLoading] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [googleNotice, setGoogleNotice] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: isApiMode
      ? { email: '', password: '' }
      : {
          email: 'aarav.mehta@northbridge.edu',
          password: 'Password123',
        },
  })

  const onSubmit = async (values: LoginFormValues) => {
    setGoogleNotice(null)
    setErrorMessage(null)

    if (isApiMode) {
      try {
        setStatusMessage('Signing in via Supabase Authentication...')
        await loginApi(values.email, values.password)
        navigate('/dashboard')
      } catch (err) {
        setStatusMessage(null)
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to sign in. Please check your credentials.',
        )
      }
      return
    }

    setStatusMessage('Validated credentials in preview mode. Redirecting to overview...')
    loginDemo(values.email)
    window.setTimeout(() => {
      navigate('/dashboard')
    }, 350)
  }

  const handleGoogleSignIn = async () => {
    setErrorMessage(null)
    setGoogleNotice(null)

    if (!isApiMode) {
      setGoogleNotice(
        'Google OAuth requires API mode (VITE_DATA_MODE=api). Use email sign-in below.',
      )
      return
    }

    try {
      setIsGoogleLoading(true)
      setStatusMessage('Redirecting to Google via Supabase Authentication...')
      await loginWithGoogleApi()
    } catch (err) {
      setIsGoogleLoading(false)
      setStatusMessage(null)
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to start Google sign-in. Please try again.',
      )
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to pick up where you left off."
      footer={
        <>
          New to DocBack?{' '}
          <Link to="/register" className="font-medium text-primary hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <GoogleOAuthButton
        label="Continue with Google"
        isLoading={isGoogleLoading}
        disabled={isSubmitting}
        onClick={() => void handleGoogleSignIn()}
      />

      <Divider>or with your email</Divider>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        {statusMessage && (
          <div className="flex items-start gap-2 rounded-md border border-success/30 bg-success-soft p-3 text-xs text-success">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="flex items-start gap-2 rounded-md border border-danger/30 bg-danger-soft p-3 text-xs text-danger">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {googleNotice && (
          <div className="flex items-start gap-2 rounded-md border border-primary/25 bg-primary-soft p-3 text-xs text-on-soft">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{googleNotice}</span>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="login-email" className="text-[13px] font-medium text-ink-2">
            Email
          </Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-4" />
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="you@university.edu"
              className="pl-9"
              aria-invalid={errors.email ? true : undefined}
              {...register('email')}
            />
          </div>
          {errors.email && (
            <p className="text-xs text-danger">{errors.email.message}</p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="login-password" className="text-[13px] font-medium text-ink-2">
              Password
            </Label>
            <Link
              to="/forgot-password"
              className="text-[13px] font-medium text-primary hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-4" />
            <Input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              className="pl-9 pr-10"
              aria-invalid={errors.password ? true : undefined}
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-sm text-ink-4 hover:bg-surface-2 hover:text-ink-2 cursor-pointer"
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          {errors.password && (
            <p className="text-xs text-danger">{errors.password.message}</p>
          )}
        </div>

        <Button
          type="submit"
          size="lg"
          className="mt-1 w-full"
          disabled={isSubmitting || isGoogleLoading}
        >
          <LogIn className="size-4" />
          {isSubmitting
            ? 'Signing in...'
            : isApiMode
              ? 'Sign in'
              : 'Sign in (Preview Mode)'}
        </Button>
      </form>
    </AuthLayout>
  )
}
