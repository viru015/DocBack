import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { useAppState } from '@/hooks/useAppState'
import { cn } from '@/lib/utils'

export function Toaster() {
  const { toasts, dismissToast } = useAppState()

  if (toasts.length === 0) return null

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 bottom-[84px] z-[70] flex flex-col gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[360px]"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.variant === 'success'
            ? CheckCircle2
            : toast.variant === 'warning' || toast.variant === 'destructive'
              ? AlertTriangle
              : Info

        const toneCircle =
          toast.variant === 'success'
            ? 'bg-success-soft text-success'
            : toast.variant === 'warning'
              ? 'bg-warning-soft text-warning'
              : toast.variant === 'destructive'
                ? 'bg-danger-soft text-danger'
                : 'bg-primary-soft text-on-soft'

        return (
          <div
            key={toast.id}
            role="status"
            className="anim-slide-up pointer-events-auto flex items-start gap-3 rounded-md border border-line bg-surface p-3 text-ink shadow-pop"
          >
            <span
              className={cn(
                'mt-px flex size-6 shrink-0 items-center justify-center rounded-full',
                toneCircle,
              )}
            >
              <Icon className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-ink">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs leading-[18px] text-ink-3">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-ink-4 hover:bg-surface-2 hover:text-ink cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
