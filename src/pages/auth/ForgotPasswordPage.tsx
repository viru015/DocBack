import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { CheckCircle2, Mail } from 'lucide-react'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const forgotSchema = z.object({
  email: z.string().email('Please enter a valid email address.'),
})

type ForgotFormValues = z.infer<typeof forgotSchema>

export function ForgotPasswordPage() {
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotFormValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  })

  const onSubmit = (values: ForgotFormValues) => {
    setSubmittedEmail(values.email)
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your account email and we will simulate a password recovery link."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {submittedEmail && (
          <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-500">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Simulated recovery confirmation: if{' '}
              <strong className="font-semibold">{submittedEmail}</strong> exists in Phase 2, a
              reset link would be sent there. No real email was dispatched.
            </span>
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

        <Button type="submit" className="w-full">
          <Mail className="h-4 w-4" />
          Send Reset Link (Simulated)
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
