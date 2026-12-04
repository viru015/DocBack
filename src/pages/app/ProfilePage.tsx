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
              <Pencil className="h-4 w-4" />
              Edit Profile
            </Button>
          )
        }
      />

      {savedBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-500">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>
            {isApiMode
              ? 'Profile updated in your DocBack account.'
              : 'Profile updated in local demo storage.'}
          </span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Summary card */}
        <Card className="lg:col-span-4 h-fit">
          <CardContent className="p-6 flex flex-col items-center text-center space-y-4">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary/15 border border-primary/25 text-2xl font-bold text-primary">
              {profile.avatarInitials}
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-foreground">{profile.fullName}</h2>
              <p className="text-xs text-muted-foreground">{profile.email}</p>
            </div>
            <Badge variant="accent">{profile.educationLevel}</Badge>

            <div className="w-full border-t border-border pt-4 grid grid-cols-2 gap-3 text-center">
              <div className="rounded-lg border border-border bg-muted/30 p-3">
                <p className="text-lg font-bold text-foreground">{documents.length}</p>
                <p className="text-[11px] text-muted-foreground">Documents</p>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 p-3">
                <p className="text-lg font-bold text-foreground">{folders.length}</p>
                <p className="text-[11px] text-muted-foreground">Folders</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Details / Edit form */}
        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle>
              {isEditing ? 'Edit Student Profile' : 'Academic & Account Information'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isEditing ? (
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="prof-name">Full name</Label>
                    <Input id="prof-name" {...register('fullName')} />
                    {errors.fullName && (
                      <p className="text-xs text-destructive">{errors.fullName.message}</p>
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
                      <p className="text-[11px] text-muted-foreground">
                        Account email is managed by Supabase Auth.
                      </p>
                    )}
                    {errors.email && (
                      <p className="text-xs text-destructive">{errors.email.message}</p>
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
                    <Label htmlFor="prof-id">Student ID label (Demo)</Label>
                    <Input id="prof-id" {...register('studentIdLabel')} />
                    {errors.studentIdLabel && (
                      <p className="text-xs text-destructive">
                        {errors.studentIdLabel.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="prof-inst">School / College</Label>
                    <Input id="prof-inst" {...register('institution')} />
                    {errors.institution && (
                      <p className="text-xs text-destructive">
                        {errors.institution.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="prof-year">Academic year / Program</Label>
                    <Input id="prof-year" {...register('academicYear')} />
                    {errors.academicYear && (
                      <p className="text-xs text-destructive">
                        {errors.academicYear.message}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex justify-end gap-2 border-t border-border pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsEditing(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit">Save Profile</Button>
                </div>
              </form>
            ) : (
              <dl className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-border bg-muted/25 p-4 space-y-1">
                  <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <User className="h-3.5 w-3.5" />
                    Full name
                  </dt>
                  <dd className="text-sm font-semibold text-foreground">{profile.fullName}</dd>
                </div>

                <div className="rounded-xl border border-border bg-muted/25 p-4 space-y-1">
                  <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Mail className="h-3.5 w-3.5" />
                    Email address
                  </dt>
                  <dd className="text-sm font-semibold text-foreground break-all">
                    {profile.email}
                  </dd>
                </div>

                <div className="rounded-xl border border-border bg-muted/25 p-4 space-y-1">
                  <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <GraduationCap className="h-3.5 w-3.5" />
                    Education level
                  </dt>
                  <dd className="text-sm font-semibold text-foreground">
                    {profile.educationLevel}
                  </dd>
                </div>

                <div className="rounded-xl border border-border bg-muted/25 p-4 space-y-1">
                  <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <GraduationCap className="h-3.5 w-3.5" />
                    Academic year
                  </dt>
                  <dd className="text-sm font-semibold text-foreground">
                    {profile.academicYear}
                  </dd>
                </div>

                <div className="rounded-xl border border-border bg-muted/25 p-4 space-y-1 sm:col-span-2">
                  <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <School className="h-3.5 w-3.5" />
                    School / College
                  </dt>
                  <dd className="text-sm font-semibold text-foreground">
                    {profile.institution} ·{' '}
                    <span className="font-normal text-muted-foreground">
                      {profile.studentIdLabel}
                    </span>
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
