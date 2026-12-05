import { createContext } from 'react'
import type { ThemeDirection, ThemeMode } from '@/types'

export interface ThemeContextValue {
  theme: ThemeMode
  setTheme: (theme: ThemeMode) => void
  toggleTheme: () => void
  direction: ThemeDirection
  setDirection: (direction: ThemeDirection) => void
}

export const ThemeContext = createContext<ThemeContextValue | undefined>(undefined)
