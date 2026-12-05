import { Loader2 } from 'lucide-react'
import { GoogleIcon } from '@/components/common/AppBrand'
import { Button } from '@/components/ui/button'

interface GoogleOAuthButtonProps {
  label: string
  isLoading?: boolean
  disabled?: boolean
  onClick: () => void
  size?: 'default' | 'lg'
}

export function GoogleOAuthButton({
  label,
  isLoading = false,
  disabled = false,
  onClick,
  size = 'lg',
}: GoogleOAuthButtonProps) {
  return (
    <Button
      type="button"
      variant="secondary"
      size={size}
      className="w-full"
      disabled={disabled || isLoading}
      onClick={onClick}
    >
      {isLoading ? (
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      ) : (
        <GoogleIcon className="size-[18px]" />
      )}
      {isLoading ? 'Redirecting to Google...' : label}
    </Button>
  )
}
