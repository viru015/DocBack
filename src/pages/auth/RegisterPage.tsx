import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AlertCircle, CheckCircle2, Eye, EyeOff, Lock, Mail, User, UserPlus } from 'lucide-react'
import { GoogleOAuthButton } from '@/components/auth/GoogleOAuthButton'
import { AuthLayout, Divider, PasswordStrength } from '@/components/layout/AuthLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppState } from '@/hooks/useAppState'

const registerSchema = z
  .object({
    fullName: z.string().min(2, 'Please enter your full name.'),
    email: z.string().email('Please enter a valid email address.'),
    password: z.string().min(8, 'Password must be at least 8 characters long.'),
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  })

type RegisterFormValues = z.infer<typeof registerSchema>

export function RegisterPage() {
  const navigate = useNavigate()
  const { dataMode, registerDemo, registerApi, loginWithGoogleApi } = useAppState()
  const isApiMode = dataMode === 'api'

  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [isGoogleLoading, setIsGoogleLoading] = useState(false)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [googleNotice, setGoogleNotice] = useState<string | null>(null)

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  })

  const watchedPassword = useWatch({ control, name: 'password' }) ?? ''

  const onSubmit = async (values: RegisterFormValues) => {
    setGoogleNotice(null)
    setErrorMessage(null)

    if (isApiMode) {
      try {
        const result = await registerApi(values.fullName, values.email, values.password)
        if (result.requiresEmailConfirmation) {
          setSuccessMessage(
            'Account created. Check your inbox to confirm your email address before signing in.',
          )
        } else {
          setSuccessMessage('Account created cleanly. Opening your DocBack workspace...')
          navigate('/dashboard')
        }
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to create account. Please try again.',
        )
      }
      return
    }

    setSuccessMessage('Demo account validated. Opening your DocBack workspace...')
    registerDemo(values.fullName, values.email)
    window.setTimeout(() => {
      navigate('/dashboard')
    }, 350)
  }

  const handleGoogleSignUp = async () => {
    setErrorMessage(null)
    setGoogleNotice(null)

    if (!isApiMode) {
      setGoogleNotice(
        'Google OAuth requires API mode (VITE_DATA_MODE=api). Use email sign-up below.',
      )
      return
    }

    try {
      setIsGoogleLoading(true)
      setSuccessMessage('Redirecting to Google via Supabase Authentication...')
      await loginWithGoogleApi()
    } catch (err) {
      setIsGoogleLoading(false)
      setSuccessMessage(null)
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to start Google sign-up. Please try again.',
      )
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Free for students. Set up takes under a minute."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <GoogleOAuthButton
        label="Sign up with Google"
        isLoading={isGoogleLoading}
        disabled={isSubmitting}
        onClick={() => void handleGoogleSignUp()}
      />

      <Divider>or with your email</Divider>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        {successMessage && (
          <div className="flex items-start gap-2 rounded-md border border-success/30 bg-success-soft p-3 text-xs text-success">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <span>{successMessage}</span>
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
          <Label htmlFor="reg-name" className="text-[13px] font-medium text-ink-2">
            Full name
          </Label>
          <div className="relative">
            <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-4" />
            <Input
              id="reg-name"
              type="text"
              autoComplete="name"
              placeholder="e.g. Aarav Mehta"
              className="pl-9"
              aria-invalid={errors.fullName ? true : undefined}
              {...register('fullName')}
            />
          </div>
          {errors.fullName && (
            <p className="text-xs text-danger">{errors.fullName.message}</p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="reg-email" className="text-[13px] font-medium text-ink-2">
            Email
          </Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-4" />
            <Input
              id="reg-email"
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

        <div className="flex flex-col gap-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reg-password" className="text-[13px] font-medium text-ink-2">
              Password
            </Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-4" />
              <Input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="At least 8 characters"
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
          <PasswordStrength value={watchedPassword} />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="reg-confirm" className="text-[13px] font-medium text-ink-2">
            Confirm password
          </Label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-4" />
            <Input
              id="reg-confirm"
              type={showConfirmPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Re-enter your password"
              className="pl-9 pr-10"
              aria-invalid={errors.confirmPassword ? true : undefined}
              {...register('confirmPassword')}
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              aria-label={
                showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
              }
              className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-sm text-ink-4 hover:bg-surface-2 hover:text-ink-2 cursor-pointer"
            >
              {showConfirmPassword ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </button>
          </div>
          {errors.confirmPassword && (
            <p className="text-xs text-danger">{errors.confirmPassword.message}</p>
          )}
        </div>

        <Button
          type="submit"
          size="lg"
          className="mt-1 w-full"
          disabled={isSubmitting || isGoogleLoading}
        >
          <UserPlus className="size-4" />
          {isSubmitting
            ? 'Creating account...'
            : isApiMode
              ? 'Create account'
              : 'Create account (Preview Mode)'}
        </Button>
      </form>
    </AuthLayout>
  )
}
