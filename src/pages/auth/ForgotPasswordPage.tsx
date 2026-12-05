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
          ? 'Enter your email address and we will send a Supabase recovery link.'
          : 'Enter your account email and we will simulate a password recovery link.'
      }
      footer={
        <>
          Remembered your password?{' '}
          <Link to="/login" className="font-medium text-primary hover:underline">
            Back to sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        {submittedEmail && (
          <div className="flex items-start gap-2 rounded-md border border-success/30 bg-success-soft p-3 text-xs text-success">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <span>
              {isApiMode ? (
                <>
                  If an account exists for <strong className="font-semibold">{submittedEmail}</strong>,
                  a password recovery link has been sent.
                </>
              ) : (
                <>
                  Preview confirmation: if{' '}
                  <strong className="font-semibold">{submittedEmail}</strong> exists, a reset
                  link would be sent there. No real email was dispatched in preview mode.
                </>
              )}
            </span>
          </div>
        )}

        {errorMessage && (
          <div className="flex items-start gap-2 rounded-md border border-danger/30 bg-danger-soft p-3 text-xs text-danger">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="forgot-email" className="text-[13px] font-medium text-ink-2">
            Email address
          </Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-4" />
            <Input
              id="forgot-email"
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

        <Button type="submit" size="lg" className="mt-1 w-full" disabled={isSubmitting}>
          <Mail className="size-4" />
          {isSubmitting
            ? 'Sending...'
            : isApiMode
              ? 'Send reset link'
              : 'Send reset link (Preview Mode)'}
        </Button>
      </form>
    </AuthLayout>
  )
}
