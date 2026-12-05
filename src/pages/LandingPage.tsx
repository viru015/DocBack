import { Link } from 'react-router-dom'
import {
  ArchiveRestore,
  ArrowRight,
  BellRing,
  CheckCircle2,
  Eye,
  FolderKanban,
  Lock,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react'
import { AppBrand } from '@/components/common/AppBrand'
import { ThemeToggle } from '@/components/common/ThemeToggle'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useAppState } from '@/hooks/useAppState'

const CURRENT_YEAR = new Date().getFullYear()

const FEATURES = [
  {
    icon: FolderKanban,
    title: 'Structured Folders & Categories',
    description:
      'Organize transcripts, IDs, certificates, resumes, and tuition receipts into clear academic categories and custom folders.',
  },
  {
    icon: Eye,
    title: 'Split-Screen Document Preview',
    description:
      'Inspect PDFs and images alongside issue dates, expiry metadata, and quick actions without downloading every file.',
  },
  {
    icon: BellRing,
    title: 'Deadline & Renewal Reminders',
    description:
      'Track exam schedules, scholarship renewals, and internship application deadlines linked directly to your files.',
  },
  {
    icon: ArchiveRestore,
    title: 'Backup & Recovery Snapshots',
    description:
      'Maintain portable archive snapshots of your academic portfolio so critical records stay protected across devices.',
  },
]

const SECURITY_POINTS = [
  'Student-owned organization with clear separation of academic, career, and financial records.',
  'Designed for private cloud storage and authenticated access control in the full platform.',
  'Built-in expiry tracking so time-sensitive documents never slip past renewal windows.',
  'Clean, ad-free workspace focused on speed, reliability, and accessibility.',
]

const WORKFLOW_STEPS = [
  {
    step: '01',
    icon: UploadCloud,
    title: 'Upload & Classify',
    description:
      'Add PDFs or scans up to 10 MB, assign a category such as Academic or Career, and record issue or expiry dates.',
  },
  {
    step: '02',
    icon: FolderKanban,
    title: 'Organize & Track',
    description:
      'Group documents into semester or application folders and link upcoming exam or scholarship reminders.',
  },
  {
    step: '03',
    icon: ShieldCheck,
    title: 'Preview & Back Up',
    description:
      'Review any file in a dedicated split-screen viewer and keep recovery snapshots ready whenever you need them.',
  },
]

export function LandingPage() {
  const { dataMode, isAuthenticated } = useAppState()
  const isApiMode = dataMode === 'api'

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <AppBrand to="/" showTagline />

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-muted-foreground">
            <a href="#features" className="hover:text-foreground transition-colors">
              Features
            </a>
            <a href="#security" className="hover:text-foreground transition-colors">
              Privacy & Security
            </a>
            <a href="#how-it-works" className="hover:text-foreground transition-colors">
              How It Works
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="ghost" size="sm">
              <Link to="/login">Login</Link>
            </Button>
            <Button asChild size="sm">
              <Link to={isAuthenticated ? '/dashboard' : '/register'}>
                {isAuthenticated ? 'Open Workspace' : 'Get Started'}
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="border-b border-border bg-card/40">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:items-center lg:px-8 lg:py-20">
            <div className="space-y-6 lg:col-span-7">
              <Badge variant="accent">Built for School & College Students</Badge>

              <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-5xl leading-[1.12]">
                Every important document,{' '}
                <span className="text-primary">always within reach.</span>
              </h1>

              <p className="max-w-2xl text-base text-muted-foreground sm:text-lg">
                DocBack gives students a structured, private command center to organize
                marksheets, identity records, certificates, resumes, and fee receipts — with
                split-screen previews, deadline reminders, and recovery snapshots.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button asChild size="lg">
                  <Link to="/register">
                    Get Started
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link to="/login">Login</Link>
                </Button>
                {isAuthenticated && (
                  <Button asChild variant="secondary" size="lg">
                    <Link to="/dashboard">
                      {isApiMode ? 'Open Workspace' : 'Preview Demo Dashboard'}
                    </Link>
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-accent" />
                  PDF, JPG, JPEG & PNG support
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-accent" />
                  Dark & Light workspace themes
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-accent" />
                  Zero clutter, student-first UX
                </span>
              </div>
            </div>

            {/* Structured preview card */}
            <div className="lg:col-span-5">
              <Card className="overflow-hidden border-border shadow-lg">
                <div className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-primary" />
                    <span className="text-xs font-semibold text-foreground">
                      DocBack Library Preview
                    </span>
                  </div>
                  <Badge variant="secondary" className="text-[11px]">
                    5 Folders · 8 Files
                  </Badge>
                </div>
                <CardContent className="p-4 space-y-3">
                  {[
                    {
                      name: 'Semester 1 Marksheet.pdf',
                      cat: 'Academic',
                      size: '1.4 MB',
                      tag: 'Verified Sample',
                    },
                    {
                      name: 'Resume 2026.pdf',
                      cat: 'Career',
                      size: '627 KB',
                      tag: 'Updated Nov 30',
                    },
                    {
                      name: 'Academic Certificate.pdf',
                      cat: 'Certificates',
                      size: '2.1 MB',
                      tag: 'Exp Nov 2028',
                    },
                    {
                      name: 'Admission Receipt.pdf',
                      cat: 'Financial',
                      size: '874 KB',
                      tag: 'Fall 2026',
                    },
                  ].map((item) => (
                    <div
                      key={item.name}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/70 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {item.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {item.cat} · {item.size}
                        </p>
                      </div>
                      <Badge variant="outline" className="shrink-0 text-[11px]">
                        {item.tag}
                      </Badge>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* Feature Overview */}
        <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl space-y-2">
            <Badge variant="default">Platform Capabilities</Badge>
            <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Designed for every stage of student life
            </h2>
            <p className="text-sm text-muted-foreground sm:text-base">
              Keep admission records, semester marksheets, internship portfolios, and deadlines
              structured in one reliable workspace.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature) => {
              const Icon = feature.icon
              return (
                <Card key={feature.title} className="h-full">
                  <CardContent className="p-5 space-y-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-base font-semibold text-foreground">
                      {feature.title}
                    </h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {feature.description}
                    </p>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </section>

        {/* Privacy & Security Section */}
        <section id="security" className="border-y border-border bg-card/50">
          <div className="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:items-center lg:px-8">
            <div className="lg:col-span-6 space-y-4">
              <div className="inline-flex items-center gap-2 rounded-lg border border-accent/30 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent">
                <Lock className="h-3.5 w-3.5" />
                Privacy & Security Architecture
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Built around document privacy and student control
              </h2>
              <p className="text-sm text-muted-foreground sm:text-base leading-relaxed">
                Academic transcripts, identification cards, and financial aid statements require
                a quiet, trustworthy home. DocBack keeps your files organized without social
                feeds, noise, or third-party clutter.
              </p>
            </div>

            <div className="lg:col-span-6">
              <Card>
                <CardContent className="p-6 space-y-3.5">
                  {SECURITY_POINTS.map((point) => (
                    <div key={point} className="flex items-start gap-3">
                      <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                      <p className="text-sm text-foreground/90">{point}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl space-y-2">
            <Badge variant="accent">Simple Workflow</Badge>
            <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              How DocBack works
            </h2>
            <p className="text-sm text-muted-foreground sm:text-base">
              Three focused steps to replace scattered downloads and last-minute folder hunts.
            </p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {WORKFLOW_STEPS.map((item) => {
              const Icon = item.icon
              return (
                <Card key={item.step}>
                  <CardContent className="p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold tracking-widest text-accent">
                        STEP {item.step}
                      </span>
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/15 text-primary">
                        <Icon className="h-4 w-4" />
                      </div>
                    </div>
                    <h3 className="text-base font-semibold text-foreground">{item.title}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {item.description}
                    </p>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-card/60">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="space-y-1">
            <AppBrand to="/" />
            <p className="text-xs text-muted-foreground">
              Every important document, always within reach.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-muted-foreground">
            <Link to="/login" className="hover:text-foreground transition-colors">
              Login
            </Link>
            <Link to="/register" className="hover:text-foreground transition-colors">
              Register
            </Link>
            <Link to="/forgot-password" className="hover:text-foreground transition-colors">
              Reset Password
            </Link>
            <span>© {CURRENT_YEAR} DocBack</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
