import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap font-medium transition-[background-color,border-color,box-shadow,transform,opacity,color] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-fg hover:bg-primary-hover shadow-[0_1px_2px_var(--sh-b)]',
        primary:
          'bg-primary text-primary-fg hover:bg-primary-hover shadow-[0_1px_2px_var(--sh-b)]',
        soft: 'bg-primary-soft text-on-soft hover:bg-primary-soft/75',
        accent: 'bg-primary-soft text-on-soft hover:bg-primary-soft/75',
        destructive: 'bg-danger text-white hover:bg-danger/90 shadow-xs',
        'danger-ghost': 'text-danger hover:bg-danger-soft',
        outline:
          'bg-surface text-ink border border-line hover:bg-surface-2 hover:border-line-strong shadow-[0_1px_2px_var(--sh-a)]',
        secondary:
          'bg-surface text-ink border border-line hover:bg-surface-2 hover:border-line-strong shadow-[0_1px_2px_var(--sh-a)]',
        ghost: 'text-ink-2 hover:bg-surface-2 hover:text-ink',
        link: 'text-primary underline-offset-4 hover:underline px-0 h-auto',
        inverse: 'bg-ink text-canvas hover:bg-ink/90',
      },
      size: {
        default: 'h-9 px-3.5 text-sm rounded-md',
        md: 'h-9 px-3.5 text-sm rounded-md',
        sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-sm',
        lg: 'h-11 px-5 text-[15px] gap-2 rounded-md',
        icon: 'h-9 w-9 rounded-md',
        'icon-sm': 'h-8 w-8 rounded-sm',
        'icon-lg': 'h-11 w-11 rounded-md',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button'
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  },
)
Button.displayName = 'Button'
