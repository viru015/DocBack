import { cn } from '@/lib/utils'
import type { FolderItem } from '@/types'
import { FOLDER_COLOR_HEX } from '@/utils/visualTokens'

function hexTint(hex: string, alphaPct: number): string {
  return `color-mix(in srgb, ${hex} ${alphaPct}%, transparent)`
}

export function FolderArt({
  color = 'blue',
  colour,
  size = 52,
  className,
}: {
  color?: FolderItem['color']
  colour?: string
  size?: number
  className?: string
}) {
  const fillHex = colour ?? FOLDER_COLOR_HEX[color] ?? FOLDER_COLOR_HEX.blue
  return (
    <svg
      width={size}
      height={size * 0.78}
      viewBox="0 0 64 50"
      className={cn('shrink-0', className)}
      aria-hidden="true"
    >
      <path
        d="M3 11a5 5 0 0 1 5-5h14.6a5 5 0 0 1 3.5 1.5L30 11.5h26a5 5 0 0 1 5 5V41a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z"
        fill={hexTint(fillHex, 22)}
        stroke={hexTint(fillHex, 42)}
        strokeWidth="1"
      />
      <rect
        x="11"
        y="12"
        width="36"
        height="27"
        rx="2"
        fill="var(--paper)"
        stroke="var(--line)"
      />
      <path
        d="M16 19h18M16 24h22M16 29h12"
        stroke="var(--ink)"
        strokeOpacity="0.18"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M3 22a3 3 0 0 1 3-3h52a3 3 0 0 1 3 3v19a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z"
        fill={fillHex}
      />
      <path
        d="M3 22a3 3 0 0 1 3-3h52a3 3 0 0 1 3 3v2H3z"
        fill="#ffffff"
        fillOpacity="0.16"
      />
    </svg>
  )
}
