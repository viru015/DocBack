import type { FolderItem } from '@/types'

export const FOLDER_COLOR_HEX: Record<FolderItem['color'], string> = {
  blue: '#2f6fdb',
  teal: '#178379',
  indigo: '#5552c7',
  amber: '#c77c16',
  slate: '#5f6b7a',
}

export const CATEGORY_COLOR_HEX: Record<string, string> = {
  Academic: '#2f6fdb',
  Identity: '#6d57d0',
  Certificates: '#c2410c',
  Career: '#2a7a3f',
  Financial: '#c77c16',
  Others: '#64748b',
}

export function getCategoryHex(name: string): string {
  return CATEGORY_COLOR_HEX[name] ?? '#0f5e57'
}

export const THUMB_SIZES = {
  sm: 'h-12 w-9',
  md: 'h-[124px] w-[92px]',
  lg: 'h-[240px] w-[180px]',
} as const
