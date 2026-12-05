import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { CheckCircle2, GraduationCap, Mail, Pencil, School, User } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAppState } from '@/hooks/useAppState'
import { EDUCATION_LEVELS } from '@/utils/constants'

const profileSchema = z.object({
  fullName: z.string().min(2, 'Full name must be at least 2 characters.'),
  email: z.string().email('Please enter a valid email address.'),
  educationLevel: z.enum(['High School', 'Undergraduate', 'Postgraduate', 'Doctoral']),
  institution: z.string().min(2, 'Please enter your school or college name.'),
  academicYear: z.string().min(2, 'Please enter your current academic year or program.'),
  studentIdLabel: z.string().min(2, 'Please enter a student identifier label.'),
})

type ProfileFormValues = z.infer<typeof profileSchema>

export function ProfilePage() {
  const { dataMode, profile, documents, folders, updateProfile } = useAppState()
  const isApiMode = dataMode === 'api'
  const [isEditing, setIsEditing] = useState(false)
  const [savedBanner, setSavedBanner] = useState(false)

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: profile.fullName,
      email: profile.email,
      educationLevel: profile.educationLevel,
      institution: profile.institution,
      academicYear: profile.academicYear,
      studentIdLabel: profile.studentIdLabel,
    },
  })

  const onSubmit = (values: ProfileFormValues) => {
    updateProfile(values)
    setIsEditing(false)
    setSavedBanner(true)
    window.setTimeout(() => setSavedBanner(false), 3500)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile"
        description="Manage your student details, institution, and academic year."
        actions={
          !isEditing && (
            <Button
              type="button"
              onClick={() => {
                reset({
                  fullName: profile.fullName,
                  email: profile.email,
                  educationLevel: profile.educationLevel,
                  institution: profile.institution,
                  academicYear: profile.academicYear,
                  studentIdLabel: profile.studentIdLabel,
                })
                setIsEditing(true)
              }}
            >
              <Pencil className="size-4" />
              Edit profile
            </Button>
          )
        }
      />

      {savedBanner && (
        <div className="flex items-center gap-2 rounded-md border border-success/25 bg-success-soft px-4 py-3 text-xs text-success">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>
            {isApiMode
              ? 'Profile updated in your DocBack account.'
              : 'Profile updated in local preview storage.'}
          </span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Identity summary */}
        <Card className="lg:col-span-4 h-fit">
          <CardContent className="flex flex-col items-center space-y-4 p-6 text-center">
            <div className="flex size-16 items-center justify-center rounded-full border border-line bg-primary-soft text-xl font-semibold text-on-soft">
              {profile.avatarInitials}
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-[22px] leading-tight text-ink">
                {profile.fullName}
              </h2>
              <p className="text-xs text-ink-3">{profile.email}</p>
            </div>
            <Badge>{profile.educationLevel}</Badge>

            <div className="grid w-full grid-cols-2 gap-3 border-t border-line pt-4 text-center">
              <div className="rounded-md border border-line bg-surface-2/60 p-3">
                <p className="font-display tnum text-[24px] leading-none text-ink">
                  {documents.length}
                </p>
                <p className="mt-1 text-[11px] text-ink-3">Documents</p>
              </div>
              <div className="rounded-md border border-line bg-surface-2/60 p-3">
                <p className="font-display tnum text-[24px] leading-none text-ink">
                  {folders.length}
                </p>
                <p className="mt-1 text-[11px] text-ink-3">Folders</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Details / Edit form */}
        <Card className="lg:col-span-8">
          <CardHeader className="border-b border-line pb-4">
            <CardTitle>
              {isEditing ? 'Edit student profile' : 'Academic & account information'}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-5">
            {isEditing ? (
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="prof-name">Full name</Label>
                    <Input id="prof-name" {...register('fullName')} />
                    {errors.fullName && (
                      <p className="text-xs text-danger">{errors.fullName.message}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="prof-email">Email</Label>
                    <Input
                      id="prof-email"
                      type="email"
                      disabled={isApiMode}
                      {...register('email')}
                    />
                    {isApiMode && (
                      <p className="text-[11px] text-ink-3">
                        Account email is managed by Supabase Auth.
                      </p>
                    )}
                    {errors.email && (
                      <p className="text-xs text-danger">{errors.email.message}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label>Education level</Label>
                    <Controller
                      name="educationLevel"
                      control={control}
                      render={({ field }) => (
                        <Select value={field.value} onValueChange={field.onChange}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {EDUCATION_LEVELS.map((level) => (
                              <SelectItem key={level} value={level}>
                                {level}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="prof-id">Student ID label</Label>
                    <Input id="prof-id" {...register('studentIdLabel')} />
                    {errors.studentIdLabel && (
                      <p className="text-xs text-danger">
                        {errors.studentIdLabel.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="prof-inst">School / College</Label>
                    <Input id="prof-inst" {...register('institution')} />
                    {errors.institution && (
                      <p className="text-xs text-danger">{errors.institution.message}</p>
                    )}
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="prof-year">Academic year / Program</Label>
                    <Input id="prof-year" {...register('academicYear')} />
                    {errors.academicYear && (
                      <p className="text-xs text-danger">
                        {errors.academicYear.message}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex justify-end gap-2 border-t border-line pt-4">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setIsEditing(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit">Save changes</Button>
                </div>
              </form>
            ) : (
              <dl className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1 rounded-md border border-line bg-surface-2/40 p-4">
                  <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-4">
                    <User className="size-3.5" />
                    Full name
                  </dt>
                  <dd className="text-sm font-medium text-ink">{profile.fullName}</dd>
                </div>

                <div className="space-y-1 rounded-md border border-line bg-surface-2/40 p-4">
                  <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-4">
                    <Mail className="size-3.5" />
                    Email address
                  </dt>
                  <dd className="break-all text-sm font-medium text-ink">{profile.email}</dd>
                </div>

                <div className="space-y-1 rounded-md border border-line bg-surface-2/40 p-4">
                  <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-4">
                    <GraduationCap className="size-3.5" />
                    Education level
                  </dt>
                  <dd className="text-sm font-medium text-ink">{profile.educationLevel}</dd>
                </div>

                <div className="space-y-1 rounded-md border border-line bg-surface-2/40 p-4">
                  <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-4">
                    <GraduationCap className="size-3.5" />
                    Academic year
                  </dt>
                  <dd className="text-sm font-medium text-ink">{profile.academicYear}</dd>
                </div>

                <div className="space-y-1 rounded-md border border-line bg-surface-2/40 p-4 sm:col-span-2">
                  <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-4">
                    <School className="size-3.5" />
                    School / College
                  </dt>
                  <dd className="text-sm font-medium text-ink">
                    {profile.institution} ·{' '}
                    <span className="font-normal text-ink-3">{profile.studentIdLabel}</span>
                  </dd>
                </div>
              </dl>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
