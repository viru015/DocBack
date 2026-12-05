import type { DataMode } from '@/types'

export interface AppEnvironmentConfig {
  dataMode: DataMode
  apiBaseUrl: string
  supabaseUrl: string
  supabaseAnonKey: string
}

const metaEnv = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {}
const rawMode = (metaEnv.VITE_DATA_MODE || 'mock').toLowerCase()

export const appEnv: AppEnvironmentConfig = {
  dataMode: rawMode === 'api' ? 'api' : 'mock',
  apiBaseUrl: (metaEnv.VITE_API_BASE_URL || 'http://localhost:8080').replace(/\/+$/, ''),
  supabaseUrl: (metaEnv.VITE_SUPABASE_URL || '').replace(/\/+$/, ''),
  supabaseAnonKey: metaEnv.VITE_SUPABASE_ANON_KEY || '',
}

export function isApiBackendConfigured(): boolean {
  return Boolean(appEnv.apiBaseUrl && appEnv.supabaseUrl && appEnv.supabaseAnonKey)
}

function isLocalHttpOrigin(rawUrl: string): boolean {
  try {
    const { hostname } = new URL(rawUrl)
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1'
  } catch {
    return false
  }
}

export function getEnvConfigMismatchWarning(config: AppEnvironmentConfig): string | null {
  if (config.dataMode !== 'api' || !config.apiBaseUrl || !config.supabaseUrl) {
    return null
  }
  const apiIsLocal = isLocalHttpOrigin(config.apiBaseUrl)
  const supabaseIsLocal = isLocalHttpOrigin(config.supabaseUrl)
  if (!apiIsLocal && supabaseIsLocal) {
    return (
      'Frontend configuration mismatch: VITE_API_BASE_URL targets a remote backend while ' +
      'VITE_SUPABASE_URL targets local Supabase. Tokens issued locally will be rejected with 401.'
    )
  }
  return null
}

const initialMismatchWarning = getEnvConfigMismatchWarning(appEnv)
if (initialMismatchWarning && typeof console !== 'undefined') {
  console.warn(`[DocBack config] ${initialMismatchWarning}`)
}
