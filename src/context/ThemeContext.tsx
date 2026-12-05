import { useEffect, useState, type ReactNode } from 'react'
import { ThemeContext } from '@/context/themeContextValue'
import { storageService } from '@/services/storageService'
import type { ThemeDirection, ThemeMode } from '@/types'

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(() => storageService.getTheme())
  const [direction, setDirectionState] = useState<ThemeDirection>(() =>
    storageService.getDirection(),
  )

  useEffect(() => {
    const root = document.documentElement
    root.dataset.mode = theme
    if (theme === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
    storageService.setTheme(theme)
  }, [theme])

  useEffect(() => {
    const root = document.documentElement
    root.dataset.direction = direction
    storageService.setDirection(direction)
  }, [direction])

  const setTheme = (nextTheme: ThemeMode) => {
    setThemeState(nextTheme)
  }

  const toggleTheme = () => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'))
  }

  const setDirection = (nextDirection: ThemeDirection) => {
    setDirectionState(nextDirection)
  }

  return (
    <ThemeContext.Provider
      value={{ theme, setTheme, toggleTheme, direction, setDirection }}
    >
      {children}
    </ThemeContext.Provider>
  )
}
