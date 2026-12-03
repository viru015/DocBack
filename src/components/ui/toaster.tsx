import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { useAppState } from '@/context/AppStateContext'
import { cn } from '@/lib/utils'

export function Toaster() {
  const { toasts, dismissToast } = useAppState()

  if (toasts.length === 0) return null

  return (
    <div
      aria-live="polite"
      className="fixed right-4 bottom-4 z-[60] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.variant === 'success'
            ? CheckCircle2
            : toast.variant === 'warning' || toast.variant === 'destructive'
              ? AlertTriangle
              : Info

        return (
          <div
            key={toast.id}
            className={cn(
              'flex items-start gap-3 rounded-xl border bg-card p-3.5 text-card-foreground shadow-lg transition-all',
              toast.variant === 'success' && 'border-emerald-500/40',
              toast.variant === 'warning' && 'border-amber-500/40',
              toast.variant === 'destructive' && 'border-red-500/40',
              toast.variant === 'default' && 'border-border',
            )}
          >
            <Icon
              className={cn(
                'mt-0.5 h-4 w-4 shrink-0',
                toast.variant === 'success' && 'text-emerald-500',
                toast.variant === 'warning' && 'text-amber-500',
                toast.variant === 'destructive' && 'text-red-500',
                toast.variant === 'default' && 'text-primary',
              )}
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-muted-foreground">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
