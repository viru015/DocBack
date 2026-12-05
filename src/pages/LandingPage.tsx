import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArchiveRestore,
  ArrowRight,
  BellRing,
  Check,
  FolderKanban,
  Menu,
  Search,
  Shapes,
  ShieldCheck,
  Tag,
  Upload,
  type LucideIcon,
} from 'lucide-react'
import { AppBrand, GoogleIcon } from '@/components/common/AppBrand'
import { CategoryIconWell } from '@/components/common/CategoryBadge'
import { DocumentCard } from '@/components/common/DocumentCard'
import { FolderArt } from '@/components/common/FolderArt'
import { ThemeToggle } from '@/components/common/ThemeToggle'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useAppState } from '@/hooks/useAppState'
import { INITIAL_DOCUMENTS } from '@/mock/data'
import { cn } from '@/lib/utils'
import { DOCUMENT_CATEGORIES, STORAGE_QUOTA_BYTES } from '@/utils/constants'
import { formatBytes } from '@/utils/formatters'

const CURRENT_YEAR = new Date().getFullYear()

const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: FolderKanban,
    title: 'Folders that match your life',
    text: 'Admissions, housing, internships and coursework — group files the way you actually look for them.',
  },
  {
    icon: Shapes,
    title: 'Clear categories & custom groups',
    text: 'Academic, Identity, Certificates, Career, Financial, Others — plus custom categories when you need more.',
  },
  {
    icon: Tag,
    title: 'Tags for cross-folder search',
    text: 'Label files by semester, visa status or application round so related records stay connected.',
  },
  {
    icon: Search,
    title: 'Find any document in seconds',
    text: 'Filter by category, folder, tag or filename — or press Ctrl/⌘ K anywhere in your workspace.',
  },
  {
    icon: BellRing,
    title: 'Deadlines linked to files',
    text: 'Attach exam, fee, scholarship or renewal reminders directly to the documents they depend on.',
  },
  {
    icon: ArchiveRestore,
    title: 'Portable ZIP backups & restore',
    text: 'Create full backup archives, verify integrity checksums and restore cleanly on conflict.',
  },
]

const STEPS = [
  {
    n: '01',
    title: 'Upload',
    text: 'Drop in PDFs or scans up to 10 MB, choose a category, assign tags and optionally track issue or expiry dates.',
  },
  {
    n: '02',
    title: 'Organise',
    text: 'Group files into semester or application folders and link upcoming exam or renewal reminders.',
  },
  {
    n: '03',
    title: 'Protect',
    text: 'Preview any document inline and export validated ZIP snapshots whenever you want an extra copy.',
  },
]

const SECURITY_POINTS = [
  {
    title: 'Google OAuth PKCE & Email Auth',
    text: 'Sign in with Google via Supabase OAuth PKCE or standard email and password.',
  },
  {
    title: 'Private per-user storage isolation',
    text: 'Documents and backups live in private storage scoped strictly to your authenticated account.',
  },
  {
    title: 'Verified destructive actions',
    text: 'Deleting your account requires recent authentication verification before permanent erasure.',
  },
]

const NAV = [
  { id: 'features', label: 'Features' },
  { id: 'how', label: 'How it works' },
  { id: 'security', label: 'Security' },
]

function SectionHeading({
  eyebrow,
  title,
  text,
}: {
  eyebrow: string
  title: React.ReactNode
  text?: string
}) {
  return (
    <div className="max-w-2xl">
      <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-primary">
        {eyebrow}
      </p>
      <h2 className="font-display mt-3 text-[34px] leading-[1.08] tracking-tight text-ink sm:text-[44px]">
        {title}
      </h2>
      {text && <p className="mt-4 text-[16px] leading-relaxed text-ink-3">{text}</p>}
    </div>
  )
}

function HeroVisual() {
  const noop = () => {}
  const sampleOne = INITIAL_DOCUMENTS[0]
  const sampleTwo = INITIAL_DOCUMENTS[1] ?? INITIAL_DOCUMENTS[0]
  const sampleThree = INITIAL_DOCUMENTS[2] ?? INITIAL_DOCUMENTS[0]

  return (
    <div
      className="anim-slide-up relative mx-auto h-[400px] w-full max-w-[520px] sm:h-[440px]"
      style={{ animationDelay: '90ms' }}
    >
      <div className="absolute inset-x-0 bottom-0 top-6 overflow-hidden rounded-lg border border-line bg-surface shadow-modal">
        <div className="flex h-10 items-center gap-1.5 border-b border-line bg-canvas-elev px-4">
          <span className="size-2.5 rounded-full bg-surface-3" />
          <span className="size-2.5 rounded-full bg-surface-3" />
          <span className="size-2.5 rounded-full bg-surface-3" />
          <div className="ml-3 flex h-6 flex-1 items-center gap-2 rounded-sm border border-line bg-surface px-2 text-xs text-ink-4">
            <Search className="size-3" />
            Search documents
          </div>
        </div>

        <div className="hero-rule relative h-[calc(100%-40px)] bg-canvas">
          <div className="absolute left-6 top-5">
            <FolderArt color="blue" size={126} />
          </div>
          <div className="absolute left-3 top-[74px] w-[162px] -rotate-6 sm:left-4 sm:w-[172px]">
            <DocumentCard
              document={sampleTwo}
              folderName="Semester 6"
              staticView
              onPreview={noop}
              onRename={noop}
              onDownload={noop}
              onMove={noop}
              onDelete={noop}
            />
          </div>
          <div className="absolute left-1/2 top-5 z-10 w-[162px] -translate-x-1/2 sm:w-[172px]">
            <DocumentCard
              document={sampleOne}
              folderName="University Vault"
              staticView
              onPreview={noop}
              onRename={noop}
              onDownload={noop}
              onMove={noop}
              onDelete={noop}
            />
          </div>
          <div className="absolute right-3 top-[74px] z-20 w-[162px] rotate-6 sm:right-4 sm:w-[172px]">
            <DocumentCard
              document={sampleThree}
              folderName="Placements"
              staticView
              onPreview={noop}
              onRename={noop}
              onDownload={noop}
              onMove={noop}
              onDelete={noop}
            />
          </div>
        </div>
      </div>

      <div
        className="anim-slide-up absolute -right-1 top-0 z-30 flex items-center gap-2.5 rounded-md border border-line bg-surface px-3 py-2 shadow-pop sm:-right-3"
        style={{ animationDelay: '260ms' }}
      >
        <span className="flex size-8 items-center justify-center rounded-md bg-warning-soft text-warning">
          <BellRing className="size-4" />
        </span>
        <div>
          <p className="text-xs font-semibold text-ink">Deadline alert</p>
          <p className="text-[11px] text-ink-3">Linked to passport scan</p>
        </div>
      </div>

      <div
        className="anim-slide-up absolute -left-1 bottom-4 z-30 flex items-center gap-2.5 rounded-md border border-line bg-surface px-3 py-2 shadow-pop sm:-left-3"
        style={{ animationDelay: '400ms' }}
      >
        <span className="flex size-8 items-center justify-center rounded-md bg-success-soft text-success">
          <ArchiveRestore className="size-4" />
        </span>
        <div>
          <p className="text-xs font-semibold text-ink">Verified ZIP snapshot</p>
          <p className="text-[11px] text-ink-3">Manifest checksum OK</p>
        </div>
      </div>
    </div>
  )
}

export function LandingPage() {
  const { dataMode, isAuthenticated } = useAppState()
  const [menuOpen, setMenuOpen] = useState(false)
  const isApiMode = dataMode === 'api'

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Sticky header */}
      <header className="sticky top-0 z-40 border-b border-line/70 bg-canvas/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1160px] items-center gap-2 px-4 sm:gap-6 sm:px-6">
          <AppBrand to="/" />

          <nav className="ml-2 hidden items-center gap-1 md:flex" aria-label="Landing">
            {NAV.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="rounded-md px-3 py-1.5 text-[13.5px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            {isAuthenticated ? (
              <Button asChild size="sm" className="sm:h-9 sm:px-3.5 sm:text-sm">
                <Link to="/dashboard">
                  <span className="sm:hidden">Workspace</span>
                  <span className="hidden sm:inline">Open Workspace</span>
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" className="hidden sm:inline-flex">
                  <Link to="/login">Sign in</Link>
                </Button>
                <Button asChild>
                  <Link to="/register">
                    <span>Get started</span>
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
              </>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label="Open navigation menu"
              onClick={() => setMenuOpen(true)}
            >
              <Menu className="size-5" />
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="mx-auto max-w-[1160px] px-4 pb-14 pt-12 sm:px-6 lg:pb-20 lg:pt-20">
          <div className="grid items-center gap-12 lg:grid-cols-[1.02fr_1fr]">
            <div className="anim-slide-up">
              <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-2">
                <span className="size-1.5 rounded-full bg-success" />
                {isApiMode ? 'Student Document Vault' : 'Built for students'}
              </span>

              <h1 className="font-display mt-5 text-[42px] leading-[1.02] tracking-[-0.02em] text-ink sm:text-[56px] lg:text-[64px]">
                Every important document, <em className="text-primary">always within reach.</em>
              </h1>

              <p className="mt-5 max-w-[520px] text-[17px] leading-[1.6] text-ink-2">
                DocBack keeps your academic, identity, financial and career documents
                organised, searchable and safely backed up — in one calm workspace you can rely
                on.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                {isAuthenticated ? (
                  <Button asChild size="lg">
                    <Link to="/dashboard">
                      <span>Go to Dashboard</span>
                      <ArrowRight className="size-4" />
                    </Link>
                  </Button>
                ) : (
                  <>
                    <Button asChild size="lg">
                      <Link to="/register">
                        <span>Create free account</span>
                        <ArrowRight className="size-4" />
                      </Link>
                    </Button>
                    <Button asChild size="lg" variant="secondary">
                      <Link to="/login">
                        <GoogleIcon className="size-4" />
                        <span>Sign in</span>
                      </Link>
                    </Button>
                  </>
                )}
              </div>

              <p className="mt-4 text-[13px] text-ink-3">
                Private per-user storage · Desktop, tablet & mobile web workspace
              </p>
            </div>

            <HeroVisual />
          </div>
        </div>
      </section>

      {/* Six categories strip */}
      <section className="border-y border-line bg-surface">
        <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-center gap-x-8 gap-y-3 px-4 py-5 sm:px-6">
          <span className="w-full text-center text-xs font-semibold uppercase tracking-[0.08em] text-ink-4 lg:w-auto">
            Built-in structure
          </span>
          {DOCUMENT_CATEGORIES.map((category) => (
            <span
              key={category}
              className="inline-flex items-center gap-2 text-[13px] font-medium text-ink-2"
            >
              <CategoryIconWell category={category} size="sm" />
              {category}
            </span>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-[1160px] scroll-mt-20 px-4 py-16 sm:px-6 lg:py-24">
        <SectionHeading
          eyebrow="Features"
          title={
            <>
              Everything a student needs to stay on top of{' '}
              <em className="text-primary">paperwork</em>
            </>
          }
          text="Focused, dependable workflows that keep transcripts, IDs, certificates and receipts easy to find and ready to restore."
        />

        <div className="mt-12 grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="bg-surface p-6">
              <span className="flex size-10 items-center justify-center rounded-md bg-primary-soft text-primary">
                <f.icon className="size-5" strokeWidth={1.75} />
              </span>
              <h3 className="mt-4 text-[16px] font-semibold text-ink">{f.title}</h3>
              <p className="mt-1.5 text-[14px] leading-relaxed text-ink-3">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="scroll-mt-20 border-t border-line bg-surface">
        <div className="mx-auto max-w-[1160px] px-4 py-16 sm:px-6 lg:py-24">
          <SectionHeading
            eyebrow="How it works"
            title={
              <>
                Three habits, <em className="text-primary">zero clutter</em>
              </>
            }
          />
          <ol className="mt-12 grid gap-10 md:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n}>
                <span className="font-display text-[44px] leading-none text-primary">
                  {s.n}
                </span>
                <h3 className="mt-4 text-[16px] font-semibold text-ink">{s.title}</h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-ink-3">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Security */}
      <section
        id="security"
        className="mx-auto grid max-w-[1160px] scroll-mt-20 items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:py-24"
      >
        <div>
          <SectionHeading
            eyebrow="Privacy & Security"
            title={
              <>
                Private by default, <em className="text-primary">verified at every step</em>
              </>
            }
            text="Authenticated with Supabase JWTs, Google OAuth PKCE and server-side ownership checks on every document and backup."
          />

          <ul className="mt-8 space-y-4">
            {SECURITY_POINTS.map((p) => (
              <li key={p.title} className="flex gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
                  <Check className="size-3.5" strokeWidth={2.5} />
                </span>
                <div>
                  <p className="text-[14px] font-medium text-ink">{p.title}</p>
                  <p className="text-[13px] text-ink-3">{p.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-lg border border-line bg-surface p-5 shadow-card">
          <div className="flex items-center justify-between">
            <p className="text-[15px] font-semibold text-ink">Account Protection</p>
            <Badge variant="success" dot>
              Protected
            </Badge>
          </div>

          <div className="mt-4 flex items-center gap-3 rounded-md border border-line p-3">
            <GoogleIcon className="size-5 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-ink">Google OAuth PKCE</p>
              <p className="text-xs text-ink-3">Secure identity & recent reauth checks</p>
            </div>
            <Badge variant="secondary">Supported</Badge>
          </div>

          <div className="mt-3 flex items-center gap-3 rounded-md border border-line p-3">
            <span className="flex size-8 items-center justify-center rounded-md bg-primary-soft text-primary">
              <ShieldCheck className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-ink">Private storage access</p>
              <p className="text-xs text-ink-3">Signed URLs scoped per user & request</p>
            </div>
            <Badge variant="secondary">Private</Badge>
          </div>

          <div className="mt-3 flex items-center gap-3 rounded-md border border-line p-3">
            <span className="flex size-8 items-center justify-center rounded-md bg-primary-soft text-primary">
              <Upload className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-ink">ZIP Backup & Restore</p>
              <p className="text-xs text-ink-3">Manifest SHA-256 verification before restore</p>
            </div>
            <Badge variant="secondary">Verified</Badge>
          </div>

          <div className="mt-4 rounded-md border border-line p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-ink-3">Default student vault quota</span>
              <span className="tnum font-medium text-ink-2">
                {formatBytes(STORAGE_QUOTA_BYTES, 0)}
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
              <div className="h-full w-1/4 rounded-full bg-primary" />
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="mx-auto max-w-[1160px] px-4 pb-16 sm:px-6 lg:pb-20">
        <div className="flex flex-col items-start gap-6 rounded-xl bg-primary px-8 py-10 text-primary-fg md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-display text-[32px] leading-[1.1] tracking-tight sm:text-[38px]">
              Ready to get organised?
            </h2>
            <p className="mt-2 text-[15px] text-primary-fg/80">
              Create your account and upload your first academic record in seconds.
            </p>
          </div>
          <Button
            asChild
            size="lg"
            className="shrink-0 bg-primary-fg text-primary hover:bg-primary-fg/90"
          >
            <Link to={isAuthenticated ? '/dashboard' : '/register'}>
              <span>{isAuthenticated ? 'Open workspace' : 'Get started'}</span>
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
      </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-line">
        <div className="mx-auto grid max-w-[1160px] gap-8 px-4 py-12 sm:px-6 md:grid-cols-[1.6fr_1fr_1fr]">
          <div>
            <AppBrand to="/" />
            <p className="mt-3 max-w-xs text-[13px] leading-5 text-ink-3">
              Every important document, always within reach. A private document workspace for
              students and individuals.
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-4">
              Product
            </p>
            <ul className="mt-3 space-y-2">
              {NAV.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => scrollToSection(item.id)}
                    className="text-[13px] text-ink-2 hover:text-ink hover:underline cursor-pointer"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-4">
              Account
            </p>
            <ul className="mt-3 space-y-2">
              <li>
                <Link to="/login" className="text-[13px] text-ink-2 hover:text-ink hover:underline">
                  Sign in
                </Link>
              </li>
              <li>
                <Link
                  to="/register"
                  className="text-[13px] text-ink-2 hover:text-ink hover:underline"
                >
                  Create account
                </Link>
              </li>
              <li>
                <Link
                  to="/forgot-password"
                  className="text-[13px] text-ink-2 hover:text-ink hover:underline"
                >
                  Forgot password
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-line">
          <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-ink-4 sm:px-6">
            <span>© {CURRENT_YEAR} DocBack</span>
            <span>Every important document, always within reach.</span>
          </div>
        </div>
      </footer>

      {/* Mobile navigation dialog */}
      <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Menu</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            {NAV.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  window.setTimeout(() => scrollToSection(n.id), 60)
                }}
                className="flex h-11 items-center rounded-md px-3 text-left text-[15px] font-medium text-ink hover:bg-surface-2 cursor-pointer"
              >
                {n.label}
              </button>
            ))}
            {isAuthenticated ? (
              <Link
                to="/dashboard"
                onClick={() => setMenuOpen(false)}
                className="mt-2 flex h-11 items-center justify-center rounded-md bg-primary text-[15px] font-medium text-primary-fg"
              >
                Open Workspace
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMenuOpen(false)}
                  className={cn(
                    'mt-2 flex h-11 items-center justify-center rounded-md border border-line text-[15px] font-medium text-ink hover:bg-surface-2',
                  )}
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMenuOpen(false)}
                  className="flex h-11 items-center justify-center rounded-md bg-primary text-[15px] font-medium text-primary-fg"
                >
                  Get started
                </Link>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
