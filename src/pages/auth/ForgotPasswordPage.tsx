import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AlertCircle, CheckCircle2, Mail } from 'lucide-react'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { appEnv } from '@/config/env'
import { supabaseAuthClient } from '@/services/supabaseAuthClient'

const forgotSchema = z.object({
  email: z.string().email('Please enter a valid email address.'),
})

type ForgotFormValues = z.infer<typeof forgotSchema>

export function ForgotPasswordPage() {
  const isApiMode = appEnv.dataMode === 'api'
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotFormValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  })

  const onSubmit = async (values: ForgotFormValues) => {
    setErrorMessage(null)
    if (isApiMode) {
      try {
        await supabaseAuthClient.recoverPassword(values.email)
        setSubmittedEmail(values.email)
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to send password recovery email.',
        )
      }
      return
    }
    setSubmittedEmail(values.email)
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle={
        isApiMode
          ? 'Enter your registered email address to request a Supabase password reset link.'
          : 'Enter your account email and we will simulate a password recovery link.'
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {submittedEmail && (
          <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-500">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {isApiMode ? (
                <>
                  If an account exists for <strong className="font-semibold">{submittedEmail}</strong>,
                  a password recovery link has been sent.
                </>
              ) : (
                <>
                  Simulated recovery confirmation: if{' '}
                  <strong className="font-semibold">{submittedEmail}</strong> exists, a reset
                  link would be sent there. No real email was dispatched in mock mode.
                </>
              )}
            </span>
          </div>
        )}

        {errorMessage && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="forgot-email">Email address</Label>
          <Input
            id="forgot-email"
            type="email"
            autoComplete="email"
            placeholder="you@university.edu"
            {...register('email')}
          />
          {errors.email && (
            <p className="text-xs text-destructive">{errors.email.message}</p>
          )}
        </div>

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          <Mail className="h-4 w-4" />
          {isSubmitting
            ? 'Sending...'
            : isApiMode
              ? 'Send Reset Link'
              : 'Send Reset Link (Simulated)'}
        </Button>

        <p className="text-center text-xs text-muted-foreground pt-1">
          Remembered your password?{' '}
          <Link to="/login" className="font-medium text-primary hover:underline">
            Back to Login
          </Link>
        </p>
      </form>
    </AuthLayout>
  )
}
